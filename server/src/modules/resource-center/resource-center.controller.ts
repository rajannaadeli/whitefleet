import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { authService } from '../auth/auth.service';
import { deleteResourceGroupChatRoom, syncResourceGroupChatRoom } from './group-chat-sync';
import {
  forkGlobalDocument,
  forkGlobalInventoryTemplate,
  forkGlobalTaskTemplate,
  ForkGlobalResourceError,
} from './fork-global-resources.service';
import { supabaseAdmin } from '../../supabase/admin';
import { getSharedDocumentsForCompany } from '../wallet/wallet.service';

const router = Router();

type ResourceKind = 'users' | 'roles' | 'groups' | 'rosters' | 'tasks' | 'inventory';
type SimpleStatus = 'start' | 'pause' | 'stop';
type RoleRequirementOption = {
  id: string;
  name: string;
  kind: 'document' | 'training';
  source: 'company' | 'whitefleet';
};

type RosterBlockInput = {
  name: string;
  days: number;
  pattern: string[];
};

type GroupDetailsMeta = {
  notes: string;
  tags: string[];
  assignmentOption: string;
};

const GROUP_DETAILS_PREFIX = 'wf_group_meta:';

function stringifyError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function formatPersonName(user: { first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined): string {
  if (!user) return 'Unknown';
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  return name || user.email || 'Unknown';
}

function parseOptionalIsoDate(value: unknown): Date | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** YYYY-MM-DD → UTC start of day (inclusive). */
function parseDateInputStartUtc(value: unknown): Date | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0));
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

/** YYYY-MM-DD → UTC end of day (inclusive). */
function parseDateInputEndUtc(value: unknown): Date | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999));
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

function isInventoryRentalWindowActive(now: Date, rentalStart: Date, rentalEnd: Date | null | undefined): boolean {
  if (now < rentalStart) return false;
  if (rentalEnd && now > rentalEnd) return false;
  return true;
}

/** Saved on inventory_items.data when rent dates are set before an assignee exists. */
function readPendingRentCharge(data: Record<string, unknown>): { rentStartAt: Date; rentEndAt: Date | null } | null {
  const raw = data.pendingRentCharge;
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const rsRaw = o.rentStartAt;
  const reRaw = o.rentEndAt;
  const rentStartAt =
    rsRaw != null && String(rsRaw).trim() !== ''
      ? parseDateInputStartUtc(rsRaw) ?? parseOptionalIsoDate(rsRaw)
      : null;
  let rentEndAt: Date | null | undefined;
  if (reRaw === null || reRaw === '') rentEndAt = null;
  else if (reRaw !== undefined)
    rentEndAt = parseDateInputEndUtc(reRaw) ?? parseOptionalIsoDate(reRaw) ?? null;
  else rentEndAt = undefined;
  if (!rentStartAt && rentEndAt === undefined) return null;
  return {
    rentStartAt: rentStartAt ?? new Date(),
    rentEndAt: rentEndAt === undefined ? null : rentEndAt,
  };
}

function parseKind(value: string): ResourceKind {
  if (
    value === 'users' ||
    value === 'roles' ||
    value === 'groups' ||
    value === 'rosters' ||
    value === 'tasks' ||
    value === 'inventory'
  ) {
    return value;
  }
  throw new Error('Unsupported resource kind');
}

function normalizeStatus(value?: string | null): SimpleStatus {
  if (value === 'start' || value === 'active') return 'start';
  if (value === 'pause' || value === 'inactive') return 'pause';
  return 'stop';
}

function parseTagField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBigIntIds(value: unknown): bigint[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .map((item) => String(item ?? '').trim())
        .filter(Boolean)
    )
  ).map((item) => BigInt(item));
}

function parseRosterBlocks(value: unknown): RosterBlockInput[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const pattern = Array.isArray(row.pattern) ? row.pattern.map((entry) => String(entry)) : [];
      return {
        name: String(row.name ?? `Block ${index + 1}`).trim() || `Block ${index + 1}`,
        days: Number(row.days ?? pattern.length ?? 0) || pattern.length || 0,
        pattern,
      };
    })
    .filter((item): item is RosterBlockInput => Boolean(item));
}

function parseJsonObject(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Prisma.InputJsonValue;
  }
  return Prisma.JsonNull;
}

function parseJsonArray(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (Array.isArray(value)) {
    return value as Prisma.InputJsonValue;
  }
  return Prisma.JsonNull;
}

function parseGroupDetailsMeta(value: string | null | undefined): GroupDetailsMeta {
  const raw = String(value ?? '').trim();
  if (!raw) {
    return { notes: '', tags: [], assignmentOption: 'manual' };
  }
  if (!raw.startsWith(GROUP_DETAILS_PREFIX)) {
    return { notes: raw, tags: [], assignmentOption: 'manual' };
  }
  try {
    const parsed = JSON.parse(raw.slice(GROUP_DETAILS_PREFIX.length)) as Partial<GroupDetailsMeta>;
    return {
      notes: typeof parsed.notes === 'string' ? parsed.notes.trim() : '',
      tags: Array.isArray(parsed.tags) ? parsed.tags.map((item) => String(item).trim()).filter(Boolean) : [],
      assignmentOption:
        typeof parsed.assignmentOption === 'string' && parsed.assignmentOption.trim()
          ? parsed.assignmentOption.trim()
          : 'manual',
    };
  } catch {
    return { notes: raw, tags: [], assignmentOption: 'manual' };
  }
}

function encodeGroupDetailsMeta(notes: string | null | undefined, tags: string[], assignmentOption: string) {
  return `${GROUP_DETAILS_PREFIX}${JSON.stringify({
    notes: String(notes ?? '').trim(),
    tags,
    assignmentOption: assignmentOption.trim() || 'manual',
  })}`;
}

function parseRosterTime(value: unknown): Date | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const normalized = raw.length === 5 ? `${raw}:00` : raw;
  const date = new Date(`1970-01-01T${normalized}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatRosterTime(value: Date | string | null | undefined): string {
  if (!value) return '';
  const asString = typeof value === 'string' ? value : value.toISOString();
  const match = asString.match(/(\d{2}):(\d{2})/);
  return match ? `${match[1]}:${match[2]}` : '';
}

function mapRosterTemplate(row: {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  is_active: boolean | null;
  location: string | null;
  location_type: string | null;
  location_json: unknown;
  day_start: Date | null;
  day_end: Date | null;
  night_start: Date | null;
  night_end: Date | null;
  early_offset_minutes: bigint | null;
  created_at: Date | null;
  updated_at: Date | null;
  roster_blocks: Array<{ id: string; block_name: string | null; pattern: string[]; sort_order: bigint | null }>;
  user_roster?: unknown[];
}) {
  // Parse cycleStartDate from location_json if stored there
  const locationGeo = (row.location_json as Record<string, unknown> | null) ?? null;
  const cycleStartDate: string | null = locationGeo?.cycleStartDate
    ? String(locationGeo.cycleStartDate)
    : null;

  return {
    id: row.id,
    name: row.name,
    status: row.is_active ? 'active' : 'inactive',
    details: row.description ?? '',
    code: row.code ?? '',
    location: row.location ?? '',
    locationType: row.location_type ?? 'none',
    locationGeo,
    cycleStartDate,
    shiftTimes: {
      dayStart: formatRosterTime(row.day_start),
      dayEnd: formatRosterTime(row.day_end),
      nightStart: formatRosterTime(row.night_start),
      nightEnd: formatRosterTime(row.night_end),
      earlyOffset: row.early_offset_minutes != null ? Number(row.early_offset_minutes) : 60,
    },
    blocks: row.roster_blocks
      .slice()
      .sort((a, b) => Number(a.sort_order ?? 0n) - Number(b.sort_order ?? 0n))
      .map((block, index) => ({
        id: block.id,
        name: block.block_name ?? `Block ${index + 1}`,
        days: block.pattern.length,
        pattern: block.pattern ?? [],
      })),
    blocksCount: row.roster_blocks.length,
    createdAt: formatDate(row.created_at),
    updatedAt: formatDate(row.updated_at ?? row.created_at),
    assignments: Array.isArray(row.user_roster) ? row.user_roster.length : 0,
  };
}

async function listRoleRequirementOptions(companyId: string): Promise<RoleRequirementOption[]> {
  const [companyDocs, whitefleetDocs, companyTraining, whitefleetTraining] = await Promise.all([
    prismaClient.document_library.findMany({
      where: { company_id: companyId },
      orderBy: { created_at: 'desc' },
      select: { id: true, name: true },
    }),
    prismaClient.document_library.findMany({
      where: { global: true, OR: [{ status: 'start' }, { status: 'active' }] },
      orderBy: { created_at: 'desc' },
      select: { id: true, name: true },
    }),
    prismaClient.training_library.findMany({
      where: { company_id: companyId },
      orderBy: { created_at: 'desc' },
      select: { id: true, name: true },
    }),
    prismaClient.training_library.findMany({
      where: { global: true, OR: [{ status: 'start' }, { status: 'active' }] },
      orderBy: { created_at: 'desc' },
      select: { id: true, name: true },
    }),
  ]);

  return [
    ...companyDocs.map((row) => ({ id: String(row.id), name: row.name ?? '', kind: 'document' as const, source: 'company' as const })),
    ...whitefleetDocs.map((row) => ({ id: String(row.id), name: row.name ?? '', kind: 'document' as const, source: 'whitefleet' as const })),
    ...companyTraining.map((row) => ({ id: String(row.id), name: row.name ?? '', kind: 'training' as const, source: 'company' as const })),
    ...whitefleetTraining.map((row) => ({ id: String(row.id), name: row.name ?? '', kind: 'training' as const, source: 'whitefleet' as const })),
  ];
}

async function listCompanyRoleTemplateOptions(companyId: string) {
  const rows = await prismaClient.roles.findMany({
    where: { company_id: null },
    include: { roles_details: true },
    orderBy: { created_at: 'desc' },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    details: row.details ?? '',
    status: row.status ?? null,
    roleDocumentIds: row.roles_details
      .filter((item) => item.ref_table === 'document_library' && item.ref_id != null)
      .map((item) => String(item.ref_id)),
    roleTrainingIds: row.roles_details
      .filter((item) => item.ref_table === 'training_library' && item.ref_id != null)
      .map((item) => String(item.ref_id)),
    roleOtherTags: row.roles_details
      .filter((item) => item.ref_table === 'role_other_tag' && item.ref_name)
      .map((item) => item.ref_name ?? ''),
    source: 'whitefleet',
    companyId,
  }));
}

async function listCompanyRosterTemplateOptions() {
  const rows = await prismaClient.roster_templates.findMany({
    where: { global: true, is_active: true },
    include: { roster_blocks: true },
    orderBy: { created_at: 'desc' },
  });

  return rows.map((row) => ({
    ...mapRosterTemplate({ ...row }),
    source: 'whitefleet' as const,
  }));
}

async function syncRosterBlocks(
  templateId: string,
  blocks: RosterBlockInput[],
  tx: Pick<typeof prismaClient, 'roster_blocks'> = prismaClient
) {
  await tx.roster_blocks.deleteMany({ where: { template_id: templateId } });
  if (blocks.length === 0) return;

  await tx.roster_blocks.createMany({
    data: blocks.map((block, index) => ({
      template_id: templateId,
      block_name: block.name,
      pattern: block.pattern,
      sort_order: BigInt(index + 1),
      updated_at: new Date(),
    })),
  });
}

async function syncRoleRequirements(
  roleId: string,
  companyId: string,
  input: { documentIds: string[]; trainingIds: string[]; otherTags: string[] }
) {
  const parsedDocumentIds = input.documentIds.map((id) => BigInt(id));
  const parsedTrainingIds = input.trainingIds.map((id) => BigInt(id));

  const [documents, training] = await Promise.all([
    parsedDocumentIds.length
      ? prismaClient.document_library.findMany({
        where: { id: { in: parsedDocumentIds }, OR: [{ company_id: companyId }, { global: true }] },
        select: { id: true, name: true },
      })
      : Promise.resolve([]),
    parsedTrainingIds.length
      ? prismaClient.training_library.findMany({
        where: { id: { in: parsedTrainingIds }, OR: [{ company_id: companyId }, { global: true }] },
        select: { id: true, name: true },
      })
      : Promise.resolve([]),
  ]);

  await prismaClient.roles_details.deleteMany({ where: { role_id: roleId } });

  const detailRows = [
    ...documents.map((row) => ({
      role_id: roleId,
      ref_table: 'document_library',
      ref_id: row.id,
      ref_name: row.name ?? '',
    })),
    ...training.map((row) => ({
      role_id: roleId,
      ref_table: 'training_library',
      ref_id: row.id,
      ref_name: row.name ?? '',
    })),
    ...input.otherTags.map((tag) => ({
      role_id: roleId,
      ref_table: 'role_other_tag',
      ref_id: null,
      ref_name: tag,
    })),
  ];

  if (detailRows.length > 0) {
    await prismaClient.roles_details.createMany({ data: detailRows });
  }
}

async function assignRolesToUserByNames(companyId: string, userId: bigint, roleNames: string[]) {
  const normalizedRoleNames = Array.from(new Set(roleNames.map((item) => item.trim().toLowerCase()).filter(Boolean)));
  if (normalizedRoleNames.length === 0) {
    return { assignedRoleCount: 0, assignedDocumentCount: 0, pendingTrainingCount: 0 };
  }

  const allCompanyRoles = await prismaClient.roles.findMany({
    where: { company_id: companyId },
    include: { roles_details: true },
  });
  const roles = allCompanyRoles.filter((row) => normalizedRoleNames.includes((row.name ?? '').trim().toLowerCase()));

  if (roles.length === 0) {
    return { assignedRoleCount: 0, assignedDocumentCount: 0, pendingTrainingCount: 0 };
  }

  await prismaClient.$transaction(async (tx) => {
    const existingUserRoles = await tx.user_role.findMany({
      where: { user_id: userId, role_id: { in: roles.map((row) => row.id) } },
      select: { role_id: true },
    });
    const existingRoleIds = new Set(existingUserRoles.map((row) => row.role_id).filter(Boolean));
    const userRolesToCreate = roles
      .filter((row) => !existingRoleIds.has(row.id))
      .map((row) => ({ user_id: userId, role_id: row.id }));

    if (userRolesToCreate.length > 0) {
      await tx.user_role.createMany({ data: userRolesToCreate });
    }

    const documentIds = Array.from(
      new Set(
        roles
          .flatMap((row) => row.roles_details)
          .filter((row) => row.ref_table === 'document_library' && row.ref_id != null)
          .map((row) => String(row.ref_id))
      )
    ).map((id) => BigInt(id));

    if (documentIds.length > 0) {
      const existingDocs = await tx.user_documents.findMany({
        where: { user_id: userId, document_library_id: { in: documentIds } },
        select: { document_library_id: true },
      });
      const existingDocIds = new Set(existingDocs.map((row) => String(row.document_library_id)));
      const docsToCreate = documentIds
        .filter((id) => !existingDocIds.has(String(id)))
        .map((id) => ({
          user_id: userId,
          document_library_id: id,
          status: 'pending',
        }));
      if (docsToCreate.length > 0) {
        await tx.user_documents.createMany({ data: docsToCreate });
      }
    }
  });

  const documentCount = Array.from(
    new Set(
      roles
        .flatMap((row) => row.roles_details)
        .filter((row) => row.ref_table === 'document_library' && row.ref_id != null)
        .map((row) => String(row.ref_id))
    )
  ).length;
  const trainingCount = roles
    .flatMap((row) => row.roles_details)
    .filter((row) => row.ref_table === 'training_library' && row.ref_id != null).length;

  return {
    assignedRoleCount: roles.length,
    assignedDocumentCount: documentCount,
    pendingTrainingCount: trainingCount,
  };
}

router.get('/roles/requirements/options', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId } = await resolveActor(req);
    const data = await listRoleRequirementOptions(companyId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/roles/templates', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId } = await resolveActor(req);
    const data = await listCompanyRoleTemplateOptions(companyId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/rosters/templates', requireSupabaseAuth, async (_req: Request, res: Response) => {
  try {
    const data = await listCompanyRosterTemplateOptions();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * GET /roster-schedule
 * Projects roster block patterns across a date range to produce a grid of
 * worker shifts per day.
 *
 * Query params:
 *   companyId  — required (resolved by resolveActor as usual)
 *   dateFrom   — ISO date string, e.g. "2026-05-19"
 *   dateTo     — ISO date string, e.g. "2026-05-25"
 *   userId     — optional; if "me", resolves to the caller; filters to one worker
 *
 * Response:
 *   {
 *     days: string[],            // ISO date strings for each day in range
 *     workers: {
 *       userId: string,
 *       name: string,
 *       profilePhoto: string | null,
 *       rosterName: string,
 *       shifts: (string | null)[], // parallel to `days`; "D"|"N"|"S"|"O"|null
 *       shiftTimes: { dayStart, dayEnd, nightStart, nightEnd }
 *     }[]
 *   }
 */
router.get('/roster-schedule', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const { companyId, userId: actorUserId } = actor;

    const rawFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : null;
    const rawTo   = typeof req.query.dateTo   === 'string' ? req.query.dateTo   : null;
    const userIdParam = typeof req.query.userId === 'string' ? req.query.userId : null;

    if (!rawFrom || !rawTo) {
      return res.status(400).json({ success: false, error: 'dateFrom and dateTo are required' });
    }

    const dateFrom = new Date(rawFrom + 'T00:00:00Z');
    const dateTo   = new Date(rawTo   + 'T00:00:00Z');
    if (isNaN(dateFrom.getTime()) || isNaN(dateTo.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date format' });
    }
    if (dateTo < dateFrom) {
      return res.status(400).json({ success: false, error: 'dateTo must be >= dateFrom' });
    }

    // Resolve optional userId filter
    let filterUserId: bigint | null = null;
    if (userIdParam === 'me') {
      filterUserId = actorUserId;
    } else if (userIdParam) {
      filterUserId = BigInt(userIdParam);
    }

    // Build days array
    const days: string[] = [];
    const cur = new Date(dateFrom);
    while (cur <= dateTo) {
      days.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    // Fetch rosters + their blocks + their assigned users
    const rosters = await prismaClient.roster_templates.findMany({
      where: { company_id: companyId },
      include: {
        roster_blocks: { orderBy: { sort_order: 'asc' } },
        user_roster: {
          where: filterUserId ? { user_id: filterUserId } : undefined,
          include: {
            users: {
              select: {
                id: true,
                first_name: true,
                last_name: true,
                user_details: {
                  where: { company_id: companyId },
                  select: { profile_photo: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    // Pure TS shift projection — no extra queries
    function getShift(
      blocks: { days: number; pattern: string[] }[],
      origin: Date,
      target: Date,
    ): string | null {
      const totalDays = blocks.reduce((s, b) => s + b.days, 0);
      if (totalDays === 0) return null;
      const daysSince = Math.floor(
        (target.getTime() - origin.getTime()) / 86_400_000,
      );
      const pos = ((daysSince % totalDays) + totalDays) % totalDays;
      let cursor = 0;
      for (const block of blocks) {
        if (pos < cursor + block.days) {
          return block.pattern[pos - cursor] ?? null;
        }
        cursor += block.days;
      }
      return null;
    }

    type WorkerRow = {
      userId: string;
      name: string;
      profilePhoto: string | null;
      rosterName: string;
      shifts: (string | null)[];
      shiftTimes: {
        dayStart: string | null;
        dayEnd: string | null;
        nightStart: string | null;
        nightEnd: string | null;
      };
    };

    const workers: WorkerRow[] = [];

    for (const roster of rosters) {
      const blocks = roster.roster_blocks
        .sort((a, b) => Number(a.sort_order ?? 0n) - Number(b.sort_order ?? 0n))
        .map((b) => ({ days: b.pattern.length, pattern: b.pattern }));

      // Use cycleStartDate from location_json if set, otherwise fall back to created_at
      const locationGeo = (roster.location_json as Record<string, unknown> | null) ?? null;
      const cycleStartRaw = locationGeo?.cycleStartDate
        ? String(locationGeo.cycleStartDate)
        : null;
      const origin = cycleStartRaw
        ? new Date(cycleStartRaw + 'T00:00:00Z')
        : new Date(roster.created_at ?? Date.now());
      origin.setUTCHours(0, 0, 0, 0);

      for (const ur of roster.user_roster) {
        if (!ur.users) continue;
        const u = ur.users;
        const shifts = days.map((d) =>
          getShift(blocks, origin, new Date(d + 'T00:00:00Z')),
        );
        workers.push({
          userId: String(u.id),
          name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || 'Unknown',
          profilePhoto: u.user_details[0]?.profile_photo ?? null,
          rosterName: roster.name,
          shifts,
          shiftTimes: {
            dayStart:   roster.day_start   ? formatRosterTime(roster.day_start)   : null,
            dayEnd:     roster.day_end     ? formatRosterTime(roster.day_end)     : null,
            nightStart: roster.night_start ? formatRosterTime(roster.night_start) : null,
            nightEnd:   roster.night_end   ? formatRosterTime(roster.night_end)   : null,
          },
        });
      }
    }

    return res.status(200).json({ success: true, data: { days, workers } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/inventory/templates/global', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const rows = await prismaClient.inventory_templates.findMany({
      where: { company_id: null },
      orderBy: { created_at: 'desc' },
    });

    const data = rows.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status ?? null,
      details: '',
      rentable: Boolean(row.is_rentable),
      category: row.category ?? 'other',
      itemCount: 0,
      source: 'whitefleet',
      companyId: actor.companyId,
    }));
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * GET /inventory/templates/:id — asset type detail with its individual assets (items).
 * Registered after `/inventory/templates/global` so the literal route wins.
 */
router.get('/inventory/templates/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const detail = await getInventoryTemplateDetail(actor.companyId, String(req.params.id));
    if (!detail) return res.status(404).json({ success: false, error: 'Asset type not found' });
    return res.status(200).json({ success: true, data: detail });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

// ─── Asset map: roster geofence extraction (mirrors client lib/roster-geo) ────

interface ServerRosterGeo { lat: number; lng: number; radiusMeters: number; }
function extractRosterGeoServer(r: { location_type: string | null; location_json: unknown; location: string | null }): ServerRosterGeo | null {
  if (r.location_type !== 'geo') return null;
  const g = r.location_json as { lat?: unknown; lng?: unknown; radiusMeters?: unknown } | null;
  if (g && g.lat != null && g.lng != null) {
    return { lat: Number(g.lat), lng: Number(g.lng), radiusMeters: Number(g.radiusMeters ?? 200) };
  }
  if (r.location) {
    try {
      const p = JSON.parse(r.location) as { lat?: unknown; lng?: unknown; radiusMeters?: unknown };
      if (p && p.lat != null && p.lng != null) return { lat: Number(p.lat), lng: Number(p.lng), radiusMeters: Number(p.radiusMeters ?? 200) };
    } catch { /* plain text address */ }
  }
  return null;
}

/**
 * GET /asset-map?companyId= — data for the Roster / Worker / Asset map.
 *
 * Asset location is DERIVED, never measured (no asset has GPS). Resolution order:
 *   • Vehicle (locatable): assigned worker's last clock location today →
 *     else the worker's roster geofence → else unlocated.
 *   • Everything else: the worker's roster geofence → else unlocated.
 * Worker location itself only exists at clock-in / clock-out, so every derived
 * asset position is flagged `estimated` with an `asOf` timestamp.
 */
router.get('/asset-map', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const companyId = actor.companyId;

    // Accept optional date param (yyyy-MM-dd), default to today
    const rawDate = typeof req.query.date === 'string' ? req.query.date.trim() : null;
    const baseDate = rawDate ? new Date(rawDate + 'T00:00:00') : new Date();
    if (isNaN(baseDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date format. Use yyyy-MM-dd.' });
    }
    const dayStart = new Date(baseDate); dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(baseDate); dayEnd.setHours(23, 59, 59, 999);

    // 1. Rosters with a geofence centre.
    const rosters = await prismaClient.roster_templates.findMany({
      where: { company_id: companyId },
      select: { id: true, name: true, location: true, location_type: true, location_json: true },
    });
    const rosterGeoById = new Map<string, ServerRosterGeo & { name: string }>();
    const rosterSites: Array<{ id: string; name: string; lat: number; lng: number; radiusMeters: number }> = [];
    for (const r of rosters) {
      const geo = extractRosterGeoServer(r);
      if (geo) {
        rosterGeoById.set(r.id, { ...geo, name: r.name });
        rosterSites.push({ id: r.id, name: r.name, lat: geo.lat, lng: geo.lng, radiusMeters: geo.radiusMeters });
      }
    }

    // 2. Workers + their latest attendance today + assigned roster (fallback).
    const workerRows = await prismaClient.users.findMany({
      where: { is_platform_staff: false, user_company_memberships: { some: { company_id: companyId, status: 'active' } } },
      select: {
        id: true, first_name: true, last_name: true, email: true,
        user_details: { where: { company_id: companyId }, select: { profile_photo: true }, take: 1 },
        user_attendance: {
          where: { check_in_time: { gte: dayStart, lte: dayEnd } },
          orderBy: { check_in_time: 'desc' }, take: 1,
          select: { check_in_time: true, check_out_time: true, check_in_lat: true, check_in_lng: true, check_out_lat: true, check_out_lng: true, roster_id: true },
        },
        user_roster: { select: { roster_id: true }, take: 1 },
      },
    });

    interface WorkerInfo {
      id: string; name: string; profilePhoto: string | null;
      lat: number | null; lng: number | null; asOf: string | null;
      clockStatus: 'clocked_in' | 'completed' | 'not_in'; stale: boolean; rosterId: string | null;
    }
    const workerById = new Map<string, WorkerInfo>();
    for (const w of workerRows) {
      const att = w.user_attendance[0];
      let lat: number | null = null, lng: number | null = null, asOf: string | null = null;
      let clockStatus: WorkerInfo['clockStatus'] = 'not_in';
      let stale = false;
      if (att) {
        if (att.check_out_time) {
          lat = att.check_out_lat != null ? Number(att.check_out_lat) : (att.check_in_lat != null ? Number(att.check_in_lat) : null);
          lng = att.check_out_lng != null ? Number(att.check_out_lng) : (att.check_in_lng != null ? Number(att.check_in_lng) : null);
          asOf = formatDate(att.check_out_time);
          clockStatus = 'completed';
          stale = true; // clocked out — last known position
        } else {
          lat = att.check_in_lat != null ? Number(att.check_in_lat) : null;
          lng = att.check_in_lng != null ? Number(att.check_in_lng) : null;
          asOf = formatDate(att.check_in_time);
          clockStatus = 'clocked_in';
        }
      }
      workerById.set(String(w.id), {
        id: String(w.id),
        name: `${w.first_name ?? ''} ${w.last_name ?? ''}`.trim() || w.email || 'Unknown',
        profilePhoto: w.user_details[0]?.profile_photo ?? null,
        lat, lng, asOf, clockStatus, stale,
        rosterId: att?.roster_id ?? w.user_roster[0]?.roster_id ?? null,
      });
    }

    // 3. Assets (inventory items) with their current holder + category.
    const items = await prismaClient.inventory_items.findMany({
      where: { inventory_templates: { company_id: companyId } },
      select: {
        id: true, data: true,
        inventory_templates: { select: { name: true, category: true } },
        user_inventory: { select: { user_id: true }, take: 1 },
      },
    });

    const assets = items.map((it) => {
      const category = it.inventory_templates?.category ?? 'other';
      const locatable = category === 'vehicle';
      const data = (it.data && typeof it.data === 'object' ? it.data : {}) as Record<string, unknown>;
      const name = String(data.itemName ?? it.inventory_templates?.name ?? 'Asset');
      const holderId = it.user_inventory[0]?.user_id != null ? String(it.user_inventory[0].user_id) : null;
      const holder = holderId ? workerById.get(holderId) : undefined;

      let lat: number | null = null, lng: number | null = null;
      let source: 'worker' | 'roster' | 'unassigned' | 'unlocated' = 'unlocated';
      let asOf: string | null = null;
      let stale = false;
      let rosterName: string | null = null;

      if (!holderId) {
        source = 'unassigned';
      } else {
        const rg = holder?.rosterId ? rosterGeoById.get(holder.rosterId) : null;
        if (locatable && holder?.lat != null && holder?.lng != null) {
          lat = holder.lat; lng = holder.lng; source = 'worker'; asOf = holder.asOf; stale = holder.stale;
        } else if (rg) {
          lat = rg.lat; lng = rg.lng; source = 'roster'; rosterName = rg.name;
        } else if (locatable && holder?.lat != null && holder?.lng != null) {
          lat = holder.lat; lng = holder.lng; source = 'worker'; asOf = holder.asOf; stale = holder.stale;
        } else {
          source = 'unlocated';
        }
      }

      return {
        id: it.id,
        name,
        category,
        locatable,
        holderId,
        holderName: holder?.name ?? null,
        lat, lng,
        source,            // worker | roster | unassigned | unlocated
        estimated: source === 'worker' || source === 'roster',
        stale,             // true when derived from a clock-OUT (worker has left)
        asOf,
        rosterName,
      };
    });

    const workers = Array.from(workerById.values())
      .filter((w) => w.lat != null && w.lng != null)
      .map((w) => ({ id: w.id, name: w.name, profilePhoto: w.profilePhoto, lat: w.lat, lng: w.lng, clockStatus: w.clockStatus, asOf: w.asOf, stale: w.stale }));

    return res.status(200).json({ success: true, data: { rosterSites, workers, assets } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

export interface ActorContext {
  userId: bigint;
  companyId: string;
  email: string;
  systemrole: 'admin' | 'supervisor' | 'accountant' | 'employee';
  /** All department (group) IDs this actor belongs to in this company */
  departmentIds: string[];
  /** Department IDs where actor has supervisor or admin role — used for visibility scoping */
  supervisedDepartmentIds: string[];
}

async function resolveActor(req: Request): Promise<ActorContext> {
  const uid = req.supabaseAuth?.supabaseUserId;
  const email = req.supabaseAuth?.email?.toLowerCase() ?? '';
  if (!uid || !email) throw new Error('Unauthorized');

  const user = await prismaClient.users.findFirst({
    where: { supabase_auth_id: uid },
    select: { id: true },
  });
  if (!user) throw new Error('Unauthorized');

  const requested =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : null;

  let companyId: string;

  if (requested) {
    const [membership, adminForCompany] = await Promise.all([
      prismaClient.user_company_memberships.findFirst({
        where: { user_id: user.id, company_id: requested, status: 'active' },
        select: { company_id: true },
      }),
      prismaClient.company_admin.findFirst({
        where: { user_id: user.id, company_id: requested, is_deleted: { not: true } },
        select: { company_id: true },
      }),
    ]);
    if (membership?.company_id || adminForCompany?.company_id) {
      companyId = requested;
    } else {
      throw new Error('Invalid or unauthorized company scope');
    }
  } else {
    const detail = await prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: { not: null } },
      orderBy: { created_at: 'desc' },
      select: { company_id: true },
    });
    const adminLink = await prismaClient.company_admin.findFirst({
      where: { user_id: user.id, is_deleted: { not: true } },
      orderBy: { created_at: 'desc' },
      select: { company_id: true },
    });
    const resolved = adminLink?.company_id || detail?.company_id;
    if (!resolved) throw new Error('No company scope found');
    companyId = resolved;
  }

  // ── Resolve department memberships and system role in parallel ──────────────
  const [groupMemberships, userDetail] = await Promise.all([
    prismaClient.user_group.findMany({
      where: { user_id: user.id, groups: { company_id: companyId } },
      select: { group_id: true, role: true },
    }),
    prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: companyId },
      orderBy: { created_at: 'desc' },
      select: { systemrole: true },
    }),
  ]);

  const departmentIds = groupMemberships
    .map((g) => g.group_id)
    .filter((id): id is string => id != null);

  const supervisedDepartmentIds = groupMemberships
    .filter((g) => ['admin', 'supervisor'].includes(g.role ?? ''))
    .map((g) => g.group_id)
    .filter((id): id is string => id != null);

  const systemrole = (userDetail?.systemrole ?? 'employee') as ActorContext['systemrole'];

  return { userId: user.id, companyId, email, systemrole, departmentIds, supervisedDepartmentIds };
}

async function resolveActorAsCompanyAdmin(req: Request): Promise<{ userId: bigint; companyId: string; email: string }> {
  const actor = await resolveActor(req);
  const admin = await prismaClient.company_admin.findFirst({
    where: {
      company_id: actor.companyId,
      user_id: actor.userId,
      is_deleted: { not: true },
    },
    select: { id: true },
  });
  if (!admin) {
    throw new Error('Forbidden: company admins only');
  }
  return actor;
}

async function listUsers(companyId: string, departmentIds?: string[] | null) {
  const rows = await prismaClient.users.findMany({
    where: {
      user_company_memberships: {
        some: { company_id: companyId },
      },
      // Scope to specific dept(s) when provided
      ...(departmentIds && departmentIds.length > 0
        ? { user_group: { some: { group_id: { in: departmentIds } } } }
        : {}),
    },
    orderBy: { created_at: 'desc' },
    include: {
      user_details: {
        where: { company_id: companyId },
        orderBy: { created_at: 'desc' },
      },
      user_role: true,
      user_group: true,
      user_company_memberships: {
        where: { company_id: companyId },
      },
    },
  });

  const adminRows = await prismaClient.company_admin.findMany({
    where: { company_id: companyId, is_deleted: { not: true } },
    select: { user_id: true },
  });
  const adminSet = new Set(adminRows.map((row) => String(row.user_id)));

  return rows.map((row) => {
    const detail = row.user_details[0];
    return {
      id: String(row.id),
      name: `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || row.email || 'Unknown',
      firstName: row.first_name ?? '',
      lastName: row.last_name ?? '',
      middleName: row.middle_name ?? '',
      email: row.email ?? '',
      phone: detail?.phone_number ?? '',
      phoneNumber: detail?.phone_number ?? '',
      profilePhoto: detail?.profile_photo ?? null,
      role: detail?.systemrole ?? 'employee',
      status: detail?.status ?? 'inactive',
      details: detail?.job_type ?? '',
      jobType: detail?.job_type ?? '',
      createdAt: formatDate(detail?.created_at ?? row.created_at),
      groupCount: row.user_group.length,
      roleCount: row.user_role.length,
      membershipStatus: row.user_company_memberships[0]?.status ?? 'inactive',
      isAdmin: adminSet.has(String(row.id)),
    };
  });
}

async function listRoles(companyId: string, systemRoleFilter?: string | null) {
  const rows = await prismaClient.roles.findMany({
    where: {
      company_id: companyId,
      ...(systemRoleFilter ? { system_role: systemRoleFilter } : {}),
    },
    orderBy: { created_at: 'desc' },
    include: { user_role: true, roles_details: true },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status ?? null,
    details: row.details ?? '',
    isSystem: row.is_system ?? false,
    systemRole: row.system_role ?? 'worker',
    mobileAccess: row.mobile_access,
    requiresCompliance: row.requires_compliance,
    createdAt: formatDate(row.created_at),
    updatedAt: formatDate(row.updated_at ?? row.created_at),
    assignments: row.user_role.length,
    permissionCount: row.roles_details.length,
    roleDocumentIds: row.roles_details
      .filter((item) => item.ref_table === 'document_library' && item.ref_id != null)
      .map((item) => String(item.ref_id)),
    roleTrainingIds: row.roles_details
      .filter((item) => item.ref_table === 'training_library' && item.ref_id != null)
      .map((item) => String(item.ref_id)),
    roleOtherTags: row.roles_details
      .filter((item) => item.ref_table === 'role_other_tag' && item.ref_name)
      .map((item) => item.ref_name ?? ''),
  }));
}

async function listGroups(companyId: string) {
  const rows = await prismaClient.groups.findMany({
    where: { company_id: companyId },
    orderBy: { created_at: 'desc' },
    include: {
      user_group: {
        orderBy: { created_at: 'asc' },
        include: {
          users: {
            select: {
              id: true,
              first_name: true,
              last_name: true,
              email: true,
              user_details: {
                where: { company_id: companyId },
                orderBy: { created_at: 'desc' },
                select: { profile_photo: true },
              },
            },
          },
        },
      },
    },
  });
  return rows.map((row) => {
    const meta = parseGroupDetailsMeta(row.details ?? '');
    const members = row.user_group
      .filter((entry) => entry.users)
      .map((entry) => {
        const user = entry.users!;
        const detail = user.user_details[0];
        const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email || 'Unknown';
        return {
          id: String(user.id),
          name,
          role: entry.role ?? 'employee',
          profilePhoto: detail?.profile_photo ?? null,
        };
      });
    const leaders = members.filter((member) =>
      ['admin', 'supervisor', 'accountant'].includes(String(member.role ?? '').toLowerCase())
    );
    const owner =
      leaders.find((member) => member.role === 'admin') ??
      leaders.find((member) => member.role === 'supervisor') ??
      leaders.find((member) => member.role === 'accountant') ??
      members[0] ??
      null;
    return {
      id: row.id,
      name: row.name,
      status: row.status ?? null,
      details: meta.notes,
      groupTags: meta.tags,
      assignmentOption: meta.assignmentOption,
      owner,
      leaders,
      members,
      membersPreview: members.slice(0, 4),
      membersExtraCount: Math.max(0, members.length - 4),
      createdAt: formatDate(row.created_at),
      updatedAt: formatDate(row.updated_at ?? row.created_at),
      assignments: row.user_group.length,
    };
  });
}

async function listRosters(companyId: string, currentUserId?: bigint, departmentIds?: string[] | null) {
  const rows = await prismaClient.roster_templates.findMany({
    where: {
      company_id: companyId,
      // Scope to depts when provided: rosters with at least one user in any of these depts
      ...(departmentIds && departmentIds.length > 0
        ? {
            user_roster: {
              some: {
                users: { user_group: { some: { group_id: { in: departmentIds } } } },
              },
            },
          }
        : {}),
    },
    orderBy: { created_at: 'desc' },
    include: { roster_blocks: true, user_roster: true },
  });
  return rows.map((row) => {
    const assignedToMe =
      currentUserId != null &&
      Array.isArray(row.user_roster) &&
      row.user_roster.some(
        (ur) => ur.user_id != null && BigInt(String(ur.user_id)) === BigInt(String(currentUserId)),
      );
    return {
      ...mapRosterTemplate(row),
      assignedToMe,
    };
  });
}

async function listTaskTemplates(companyId: string) {
  const rows = await prismaClient.task_templates.findMany({
    where: {
      company_id: companyId,
      global: { not: true },
    },
    orderBy: { created_at: 'desc' },
    include: {
      task_template_items: true,
      tasks: {
        include: {
          task_assignments: {
            select: { user_id: true },
          },
        },
      },
    },
  });
  return rows
    .filter((row) => !row.global || row.company_id != null)
    .map((row) => {
    const assignedTasks = row.tasks.filter((task) => task.task_assignments.length > 0);
    const uniqueUserIds = new Set(
      assignedTasks.flatMap((task) => task.task_assignments.map((assignment) => String(assignment.user_id ?? ''))).filter(Boolean)
    );
    const completion = (row.completion_requirements as Record<string, unknown> | null) ?? {};

    const isGlobal = Boolean(row.global) && row.company_id == null;
    return {
      id: String(row.id),
      name: row.name,
      status: row.status ?? null,
      details: row.description ?? '',
      createdAt: formatDate(row.created_at),
      updatedAt: formatDate(row.updated_at ?? row.created_at),
      itemCount: row.task_template_items.length,
      taskCount: row.tasks.length,
      userCount: uniqueUserIds.size,
      assignedCount: assignedTasks.length,
      unassignedCount: Math.max(0, row.tasks.length - assignedTasks.length),
      completion,
      type: row.type ?? '',
      customFields: Array.isArray(row.custom_fields) ? row.custom_fields : [],
      defaultPayment: (row.default_payment as Record<string, unknown> | null) ?? { unit: 'no_pay', amount: 0 },
      isGlobal,
      sourceGlobalTemplateId: row.source_global_template_id != null ? String(row.source_global_template_id) : null,
    };
  });
}

/** Asset taxonomy — keep in sync with the client ASSET_CATEGORIES list. */
const ASSET_CATEGORIES = ['vehicle', 'tool', 'device', 'ppe', 'access', 'other'] as const;
function normalizeAssetCategory(value: unknown): string {
  const v = String(value ?? '').trim().toLowerCase();
  return (ASSET_CATEGORIES as readonly string[]).includes(v) ? v : 'other';
}

async function listInventoryTemplates(companyId: string) {
  const rows = await prismaClient.inventory_templates.findMany({
    where: {
      company_id: companyId,
      global: { not: true },
    },
    orderBy: { created_at: 'desc' },
  });
  const items = await Promise.all(
    rows
      .filter((row) => !row.global || row.company_id != null)
      .map(async (row) => {
      const [itemCount, fieldCount, assignedCount] = await Promise.all([
        prismaClient.inventory_items.count({ where: { template_id: row.id } }),
        prismaClient.inventory_details.count({ where: { template_id: row.id } }),
        prismaClient.user_inventory.count({ where: { inventory_items: { template_id: row.id } } }),
      ]);
      const isGlobal = Boolean(row.global) && row.company_id == null;
      return {
        id: row.id,
        name: row.name,
        status: row.status ?? null,
        details: '',
        createdAt: formatDate(row.created_at),
        updatedAt: formatDate(row.created_at),
        itemCount,
        fieldCount,
        assignedCount,
        rentable: Boolean(row.is_rentable),
        category: row.category ?? 'other',
        isGlobal,
        sourceGlobalTemplateId: row.source_global_template_id,
      };
    }),
  );
  return items;
}

function parsePaymentInfoRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function extractPaymentAmount(value: unknown): Prisma.Decimal | null {
  const payment = parsePaymentInfoRecord(value);
  const raw = String(payment.amount ?? '').trim();
  if (!raw) return null;
  const numeric = Number(raw);
  if (Number.isNaN(numeric) || numeric <= 0) return null;
  return new Prisma.Decimal(numeric.toFixed(2));
}

async function syncInventoryRentalDeduction(
  tx: Pick<typeof prismaClient, 'inventory_pay_deductions'>,
  input: {
    companyId: string;
    userId?: bigint | null;
    inventoryItemId: string;
    templateName: string;
    paymentInfo: unknown;
    rentable: boolean;
    rentalStartAt?: Date | null;
    rentalEndAt?: Date | null;
  }
) {
  await tx.inventory_pay_deductions.deleteMany({
    where: { source_type: 'inventory_rental', source_id: input.inventoryItemId },
  });

  if (!input.rentable || !input.userId) return;

  const payment = parsePaymentInfoRecord(input.paymentInfo);
  const unit = String(payment.unit ?? '').trim();
  const amount = extractPaymentAmount(payment);
  if (!amount || unit === 'noPay') return;

  const now = new Date();
  const rentalStart = input.rentalStartAt ?? now;
  const rentalEnd = input.rentalEndAt ?? null;
  if (!isInventoryRentalWindowActive(now, rentalStart, rentalEnd)) return;

  await tx.inventory_pay_deductions.create({
    data: {
      company_id: input.companyId,
      user_id: input.userId,
      inventory_item_id: input.inventoryItemId,
      source_type: 'inventory_rental',
      source_id: input.inventoryItemId,
      amount,
      unit: unit || null,
      status: 'pending',
      reason: `${input.templateName} rental deduction`,
      metadata: {
        category: 'inventory_rental',
        inventoryItemId: input.inventoryItemId,
        paymentInfo: payment,
        rentalStartAt: rentalStart.toISOString(),
        rentalEndAt: rentalEnd ? rentalEnd.toISOString() : null,
      } as Prisma.InputJsonValue,
      updated_at: new Date(),
    },
  });
}

async function listInventoryItems(companyId: string) {
  const rows = await prismaClient.inventory_items.findMany({
    where: { inventory_templates: { company_id: companyId } },
    orderBy: [{ created_at: 'desc' }],
    include: {
      inventory_templates: true,
      user_inventory: {
        include: {
          users: {
            include: {
              user_details: {
                orderBy: { created_at: 'desc' },
                select: { profile_photo: true },
              },
            },
          },
        },
      },
    },
  });
  const itemIds = rows.map((row) => row.id);
  const deductions = itemIds.length
    ? await prismaClient.inventory_pay_deductions.findMany({
      where: {
        inventory_item_id: { in: itemIds },
        status: 'pending',
      },
      orderBy: { created_at: 'desc' },
    })
    : [];
  const deductionsByItemId = new Map<string, (typeof deductions)[number]>();
  deductions.forEach((entry) => {
    if (!entry.inventory_item_id || deductionsByItemId.has(entry.inventory_item_id)) return;
    deductionsByItemId.set(entry.inventory_item_id, entry);
  });

  const invLogRows =
    itemIds.length > 0
      ? await prismaClient.inventory_assignment_logs.findMany({
        where: { inventory_item_id: { in: itemIds } },
        orderBy: [{ started_at: 'desc' }],
        include: {
          assignee: { select: { id: true, first_name: true, last_name: true, email: true } },
          assigner: { select: { id: true, first_name: true, last_name: true, email: true } },
        },
      })
      : [];
  const invLogsByItemId = new Map<string, typeof invLogRows>();
  invLogRows.forEach((log) => {
    const list = invLogsByItemId.get(log.inventory_item_id) ?? [];
    list.push(log);
    invLogsByItemId.set(log.inventory_item_id, list);
  });

  return rows.map((row) => {
    const assignments = row.user_inventory
      .filter((entry) => entry.users)
      .map((entry) => {
        const user = entry.users!;
        const detail = user.user_details[0];
        return {
          id: String(user.id),
          name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email || 'Unknown',
          email: user.email ?? '',
          profilePhoto: detail?.profile_photo ?? null,
        };
      });
    const firstDeduction = deductionsByItemId.get(row.id);
    const data = parsePaymentInfoRecord(row.data);
    const invLogs = invLogsByItemId.get(row.id) ?? [];
    const assignmentLogs = invLogs.map((log) => ({
      id: String(log.id),
      userId: String(log.user_id),
      userName: formatPersonName(log.assignee),
      startedAt: formatDate(log.started_at),
      endedAt: formatDate(log.ended_at),
      rentalStartAt: formatDate(log.rental_start_at),
      rentalEndAt: formatDate(log.rental_end_at),
      notes: log.notes ?? null,
      assignedById: log.assigned_by != null ? String(log.assigned_by) : null,
      assignedByName: log.assigner ? formatPersonName(log.assigner) : null,
    }));
    const openLog = invLogs.find((l) => l.ended_at == null);
    const pendingParsed = readPendingRentCharge(data);
    const pendingRentCharge =
      data.pendingRentCharge && typeof data.pendingRentCharge === 'object' ? data.pendingRentCharge : null;
    const { pendingRentCharge: _omitPending, ...formDataWithoutPending } = data;

    return {
      id: row.id,
      templateId: row.template_id ?? '',
      templateName: row.inventory_templates?.name ?? '',
      itemName: String(data.itemName ?? row.inventory_templates?.name ?? 'Item'),
      status: row.status ?? '',
      createdAt: formatDate(row.created_at),
      updatedAt: formatDate(row.updated_at),
      assignees: assignments,
      assigneeNames: assignments.map((item) => item.name),
      assignmentLogs,
      currentRental: openLog
        ? {
          rentalStartAt: formatDate(openLog.rental_start_at),
          rentalEndAt: formatDate(openLog.rental_end_at),
        }
        : pendingParsed
          ? {
            rentalStartAt: formatDate(pendingParsed.rentStartAt),
            rentalEndAt: pendingParsed.rentEndAt ? formatDate(pendingParsed.rentEndAt) : null,
          }
          : null,
      pendingRentCharge,
      formData: formDataWithoutPending,
      payment: parsePaymentInfoRecord(row.payment_info),
      deduction: firstDeduction
        ? {
          id: String(firstDeduction.id),
          amount: String(firstDeduction.amount),
          unit: firstDeduction.unit ?? '',
          status: firstDeduction.status,
          createdAt: formatDate(firstDeduction.created_at),
          updatedAt: formatDate(firstDeduction.updated_at),
        }
        : null,
    };
  });
}

async function getInventoryTemplateDetail(companyId: string, templateId: string) {
  const template = await prismaClient.inventory_templates.findFirst({
    where: {
      id: templateId,
      OR: [{ company_id: companyId }, { global: true, company_id: null }],
    },
    include: { inventory_details: true },
  });
  if (!template) return null;

  const items = await listInventoryItems(companyId);
  const templateItems = items.filter((item) => item.templateId === template.id);
  const isGlobal = Boolean(template.global) && template.company_id == null;

  return {
    id: template.id,
    name: template.name,
    status: template.status ?? '',
    isRentable: Boolean(template.is_rentable),
    category: template.category ?? 'other',
    fields:
      template.data && typeof template.data === 'object' && Array.isArray((template.data as Record<string, unknown>).fields)
        ? ((template.data as Record<string, unknown>).fields as Array<Record<string, unknown>>)
        : [],
    defaultPayment: parsePaymentInfoRecord(template.default_payment),
    libraryItems: template.inventory_details.map((item) => ({
      id: String(item.item_id ?? ''),
      type: item.item_type === 'training' ? 'training' : 'information',
    })),
    itemCount: templateItems.length,
    items: templateItems,
    isGlobal,
    sourceGlobalTemplateId: template.source_global_template_id,
  };
}

async function listTaskInstances(
  companyId: string,
  userId?: bigint,
  departmentIds?: string[] | null,
) {
  // Build the assignment filter — department scoping joins through user_group
  const assignmentWhere = [
    userId !== undefined ? { user_id: userId } : null,
    departmentIds && departmentIds.length > 0
      ? { users: { user_group: { some: { group_id: { in: departmentIds } } } } }
      : null,
  ].filter(Boolean);

  const rows = await prismaClient.tasks.findMany({
    where: {
      task_templates: { company_id: companyId },
      ...(assignmentWhere.length > 0
        ? { task_assignments: { some: Object.assign({}, ...assignmentWhere) } }
        : {}),
    },
    orderBy: [{ scheduled_at: 'asc' }, { created_at: 'desc' }],
    include: {
      task_templates: true,
      task_assignments: {
        include: {
          users: {
            include: {
              user_details: {
                orderBy: { created_at: 'desc' },
                select: { profile_photo: true },
              },
            },
          },
        },
      },
    },
  });

  const taskIds = rows.map((r) => r.id);
  const assignmentLogRows =
    taskIds.length > 0
      ? await prismaClient.task_assignment_logs.findMany({
        where: { task_id: { in: taskIds } },
        orderBy: [{ started_at: 'desc' }],
        include: {
          assignee: { select: { id: true, first_name: true, last_name: true, email: true } },
          assigner: { select: { id: true, first_name: true, last_name: true, email: true } },
        },
      })
      : [];
  const logsByTaskId = new Map<bigint, typeof assignmentLogRows>();
  assignmentLogRows.forEach((log) => {
    const list = logsByTaskId.get(log.task_id) ?? [];
    list.push(log);
    logsByTaskId.set(log.task_id, list);
  });

  return rows.map((row) => {
    const assignments = row.task_assignments
      .filter((entry) => entry.users)
      .map((entry) => {
        const user = entry.users!;
        const detail = user.user_details[0];
        return {
          id: String(user.id),
          name: `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email || 'Unknown',
          email: user.email ?? '',
          profilePhoto: detail?.profile_photo ?? null,
          status: entry.status ?? 'assigned',
        };
      });
    const logs = logsByTaskId.get(row.id) ?? [];
    const assignmentLogs = logs.map((log) => ({
      id: String(log.id),
      userId: String(log.user_id),
      userName: formatPersonName(log.assignee),
      startedAt: formatDate(log.started_at),
      endedAt: formatDate(log.ended_at),
      notes: log.notes ?? null,
      assignedById: log.assigned_by != null ? String(log.assigned_by) : null,
      assignedByName: log.assigner ? formatPersonName(log.assigner) : null,
    }));
    // Extract completion data from task data field (stored under completionData key)
    const taskData = (row.data ?? {}) as Record<string, unknown>;
    const completionData = taskData.completionData ?? null;
    const { completionData: _omitCompletion, ...creationData } = taskData;
    void _omitCompletion;

    // Forward template's completion requirements and custom fields for frontend rendering
    const tpl = row.task_templates;
    const completionRequirements = (tpl?.completion_requirements as Record<string, boolean> | null) ?? {};
    const templateCustomFields = Array.isArray(tpl?.custom_fields) ? tpl.custom_fields : [];

    return {
      id: String(row.id),
      templateId: String(row.template_id ?? ''),
      templateName: row.task_templates?.name ?? '',
      name: row.title ?? '',
      details: row.description ?? '',
      status: row.status ?? '',
      priority: row.priority ?? '',
      dueDate: formatDate(row.due_date),
      scheduledAt: formatDate(row.scheduled_at),
      createdAt: formatDate(row.created_at),
      assignees: assignments,
      assigneeNames: assignments.map((item) => item.name),
      assignmentLogs,
      data: creationData,
      scheduling: row.scheduling_config ?? {},
      payment: row.payment_info ?? {},
      completionData,
      completionRequirements,
      templateCustomFields,
    };
  });
}

async function getTaskTemplateDetail(companyId: string, templateId: number) {
  const template = await prismaClient.task_templates.findFirst({
    where: {
      id: templateId,
      OR: [{ company_id: companyId }, { global: true, company_id: null }],
    },
    include: { task_template_items: true },
  });
  if (!template) return null;

  const instances = await listTaskInstances(companyId);
  const templateInstances = instances.filter((item) => item.templateId === String(template.id));
  const isGlobal = Boolean(template.global) && template.company_id == null;

  return {
    id: String(template.id),
    name: template.name,
    details: template.description ?? '',
    status: template.status ?? '',
    type: template.type ?? '',
    customFields: Array.isArray(template.custom_fields) ? template.custom_fields : [],
    completion: (template.completion_requirements as Record<string, unknown> | null) ?? {},
    defaultPayment: (template.default_payment as Record<string, unknown> | null) ?? {},
    libraryItems: template.task_template_items.map((item) => ({
      id: item.item_id ?? '',
      type: item.item_type === 'training' ? 'training' : 'information',
    })),
    taskCount: templateInstances.length,
    tasks: templateInstances,
    isGlobal,
    sourceGlobalTemplateId: template.source_global_template_id != null ? String(template.source_global_template_id) : null,
  };
}

/** Rebuild Team Chat rooms + participants for every Resource Center group (e.g. after DB-only admin changes). Company admins only. */
router.post('/groups/sync-chats', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const rows = await prismaClient.groups.findMany({
      where: { company_id: actor.companyId },
      select: { id: true },
    });
    for (const g of rows) {
      await syncResourceGroupChatRoom(prismaClient, { groupId: g.id, companyId: actor.companyId });
    }
    return res.status(200).json({ success: true, data: { syncedCount: rows.length } });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── Specific task routes (MUST be before /:kind catch-all) ─────────────────

router.get('/tasks/instances/all', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const departmentId = typeof req.query.departmentId === 'string'
      ? req.query.departmentId.trim() || null
      : null;
      
    let effectiveDeptIds: string[] | null = null;
    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedDepartmentIds.length === 0) return res.status(200).json({ success: true, data: [] });
      if (departmentId) {
        effectiveDeptIds = actor.supervisedDepartmentIds.includes(departmentId) ? [departmentId] : [];
      } else {
        effectiveDeptIds = actor.supervisedDepartmentIds;
      }
    } else if (departmentId) {
      effectiveDeptIds = [departmentId];
    }

    const data = await listTaskInstances(actor.companyId, undefined, effectiveDeptIds);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/tasks/instances/mine', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const departmentId = typeof req.query.departmentId === 'string'
      ? req.query.departmentId.trim() || null
      : null;
    const data = await listTaskInstances(actor.companyId, actor.userId, departmentId ? [departmentId] : null);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/tasks/templates/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const templateId = Number(req.params.id);
    const data = await getTaskTemplateDetail(actor.companyId, templateId);
    if (!data) {
      return res.status(404).json({ success: false, error: 'Task template not found' });
    }
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

// ─── Global task templates (for client "Import from Platform" feature) ────────

router.get('/tasks/global-templates', requireSupabaseAuth, async (_req: Request, res: Response) => {
  try {
    const rows = await prismaClient.task_templates.findMany({
      where: { global: true, company_id: null },
      orderBy: { created_at: 'desc' },
    });
    const data = rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      details: row.description ?? '',
      status: row.status ?? null,
      type: row.type ?? 'general',
      customFields: Array.isArray(row.custom_fields) ? row.custom_fields : [],
      completion: (row.completion_requirements as Record<string, unknown> | null) ?? {},
      defaultPayment: (row.default_payment as Record<string, unknown> | null) ?? { unit: 'no_pay', amount: 0 },
      isGlobal: true,
    }));
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

// ─── Generic /:kind list ─────────────────────────────────────────────────────

router.get('/:kind', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveActor(req);
    const { companyId, userId } = actor;

    // ── Resolve effective department IDs for data scoping ──────────────────────
    // Admin: can optionally pass ?departmentId=xxx to filter down
    // Supervisor: ALWAYS scoped to their supervised departments (enforced server-side)
    const requestedDeptId = typeof req.query.departmentId === 'string'
      ? req.query.departmentId.trim() || null
      : null;

    let effectiveDeptIds: string[] | null = null;

    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedDepartmentIds.length === 0) {
        // Supervisor with no departments assigned — return empty data
        return res.status(200).json({ success: true, data: [] });
      }
      // If they explicitly requested a specific dept, validate it's one of theirs
      if (requestedDeptId) {
        effectiveDeptIds = actor.supervisedDepartmentIds.includes(requestedDeptId)
          ? [requestedDeptId]
          : []; // invalid selection for this supervisor — return empty
      } else {
        effectiveDeptIds = actor.supervisedDepartmentIds;
      }
    } else if (requestedDeptId) {
      // Admin or accountant with an explicit dept filter
      effectiveDeptIds = [requestedDeptId];
    }
    // else: admin with no filter → effectiveDeptIds stays null → sees everything

    const systemRoleFilter = typeof req.query.systemRole === 'string' ? req.query.systemRole.trim() || null : null;

    const data =
      kind === 'users'
        ? await listUsers(companyId, requestedDeptId ? [requestedDeptId] : null)
        : kind === 'roles'
          ? await listRoles(companyId, systemRoleFilter)
          : kind === 'groups'
            ? await listGroups(companyId)
            : kind === 'rosters'
              ? await listRosters(companyId, userId, effectiveDeptIds)
              : kind === 'tasks'
                ? await listTaskTemplates(companyId)
                : await listInventoryTemplates(companyId);

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});


// (task/inventory specific GET routes moved above /:kind — see above)


// ─── File Upload for Task Completion Proofs ───────────────────────────────────
// Accepts a base64-encoded file as JSON payload (no multipart needed).
// Uploads to Supabase Storage and returns a signed public URL.
// Bucket: "task-completion" (must exist in Supabase project — public read policy)
router.post('/tasks/upload-completion-file', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const body = req.body as Record<string, unknown>;

    const base64Data = String(body.data ?? '').trim();
    const mimeType = String(body.mimeType ?? 'application/octet-stream');
    const fileNameHint = String(body.fileName ?? 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
    const taskId = String(body.taskId ?? 'unknown');

    if (!base64Data) {
      return res.status(400).json({ success: false, error: 'No file data provided' });
    }

    const TASK_BUCKET = 'task-completion';

    // Strip data URI prefix if present
    const raw = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(raw, 'base64');

    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('jpg') || mimeType.includes('jpeg') ? 'jpg' : mimeType.includes('pdf') ? 'pdf' : mimeType.includes('webp') ? 'webp' : 'jpg';
    const objectPath = `company/${actor.companyId}/task-${taskId}/${Date.now()}_${fileNameHint}.${ext}`;

    // Ensure the bucket exists — create it on first ever upload (same pattern as wallet uploads).
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    if (!buckets?.some((b) => b.name === TASK_BUCKET)) {
      await supabaseAdmin.storage.createBucket(TASK_BUCKET, {
        public: true,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'],
        fileSizeLimit: 15 * 1024 * 1024,
      });
    }

    const { error: uploadError } = await supabaseAdmin.storage
      .from(TASK_BUCKET)
      .upload(objectPath, buffer, { contentType: mimeType, upsert: true });

    if (uploadError) {
      throw new Error(`File storage failed: ${uploadError.message}`);
    }

    const { data: urlData } = supabaseAdmin.storage
      .from(TASK_BUCKET)
      .getPublicUrl(objectPath);

    return res.status(200).json({
      success: true,
      data: { url: urlData.publicUrl, storagePath: objectPath },
    });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

router.patch('/tasks/instances/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const adminRow = await prismaClient.company_admin.findFirst({
      where: { user_id: actor.userId, company_id: actor.companyId, is_deleted: { not: true } },
      select: { id: true },
    });
    const isAdmin = Boolean(adminRow);
    const isSupervisor = actor.systemrole === 'supervisor';

    const id = BigInt(String(req.params.id));
    const body = req.body as Record<string, unknown>;

    // ── Permission gate ──────────────────────────────────────────────────────────
    // Admins: full access. Supervisors: their department tasks. Workers: own assigned tasks only.
    let isWorkerSelfUpdate = false;
    if (!isAdmin && !isSupervisor) {
      const assignedToMe = await prismaClient.task_assignments.findFirst({
        where: { task_id: id, user_id: actor.userId },
        select: { id: true },
      });
      if (!assignedToMe) {
        return res.status(403).json({ success: false, error: 'You are not assigned to this task' });
      }
      isWorkerSelfUpdate = true;
    }

    const assignmentWhere = isAdmin ? undefined : isWorkerSelfUpdate
      ? { user_id: actor.userId }
      : actor.supervisedDepartmentIds.length > 0
        ? { users: { user_group: { some: { group_id: { in: actor.supervisedDepartmentIds } } } } }
        : { user_id: BigInt(0) };

    const existing = await prismaClient.tasks.findFirst({
      where: {
        id,
        task_templates: { company_id: actor.companyId },
        ...(assignmentWhere ? { task_assignments: { some: assignmentWhere } } : {})
      },
      select: { id: true, status: true, data: true },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Task not found or you do not have permission to modify it' });
    }

    // ── Verified status lock — once verified, NO further status changes are permitted ──
    if (existing.status === 'verified') {
      return res.status(403).json({ success: false, error: 'Task is verified and locked. Status cannot be changed.' });
    }

    const nextStatus = String(body.status ?? '').trim();

    // Workers may only transition their own tasks to in_progress or completed
    if (isWorkerSelfUpdate && nextStatus) {
      const workerAllowed = ['in_progress', 'completed'];
      if (!workerAllowed.includes(nextStatus)) {
        return res.status(403).json({ success: false, error: `Workers can only set status to: ${workerAllowed.join(', ')}` });
      }
    }

    const data: Record<string, unknown> = { updated_at: new Date() };
    if (nextStatus) data.status = nextStatus;

    // Persist completionData
    if (body.completionData !== undefined) {
      const currentTaskData = (existing.data ?? {}) as Record<string, unknown>;
      const cd = body.completionData && typeof body.completionData === 'object' ? body.completionData as Record<string, unknown> : null;
      data.data = { ...currentTaskData, completionData: cd } as Prisma.InputJsonValue;
    }

    // Admin/supervisor-only fields — workers skip these
    if (!isWorkerSelfUpdate) {
      if (body.title !== undefined) data.title = String(body.title ?? '').trim() || null;
      if (body.priority !== undefined) data.priority = String(body.priority ?? '');
      if (body.scheduledAt !== undefined) data.scheduled_at = body.scheduledAt ? new Date(String(body.scheduledAt)) : null;
      if (body.scheduling !== undefined) {
        const scheduling = body.scheduling && typeof body.scheduling === 'object' ? (body.scheduling as Record<string, unknown>) : {};
        data.scheduling_config = scheduling as Prisma.InputJsonValue;

        const startDateRaw = String(scheduling.startDate ?? '').trim();
        const timeRaw = String(scheduling.time ?? '').trim();
        data.scheduled_at = startDateRaw
          ? new Date(timeRaw ? `${startDateRaw}T${timeRaw}:00` : `${startDateRaw}T00:00:00`)
          : null;
        data.due_date = data.scheduled_at;
      }
      if (body.payment !== undefined) {
        data.payment_info = body.payment && typeof body.payment === 'object' ? (body.payment as Prisma.InputJsonValue) : Prisma.JsonNull;
      }
    }

    const assigneeId = body.assigneeId === undefined ? undefined : String(body.assigneeId ?? '').trim();
    const assignmentNotes =
      body.assignmentNotes === undefined ? undefined : String(body.assignmentNotes ?? '').trim();
    const assignmentStartAt = parseOptionalIsoDate(body.assignmentStartAt);
    const assignmentEndedAt = parseOptionalIsoDate(body.assignmentEndedAt);

    const updated = await prismaClient.$transaction(async (tx) => {
      const task = await tx.tasks.update({
        where: { id },
        data,
      });

      if (assigneeId !== undefined) {
        const current = await tx.task_assignments.findFirst({
          where: { task_id: id },
          select: { user_id: true },
        });
        const currentId = current?.user_id != null ? String(current.user_id) : '';
        const nextId = assigneeId ? assigneeId : '';
        if (currentId !== nextId) {
          const endPreviousAt = assignmentEndedAt ?? new Date();
          await tx.task_assignment_logs.updateMany({
            where: { task_id: id, ended_at: null },
            data: { ended_at: endPreviousAt },
          });

          await tx.task_assignments.deleteMany({ where: { task_id: id } });
          if (assigneeId) {
            const startedAt = assignmentStartAt ?? new Date();
            await tx.task_assignments.create({
              data: {
                task_id: id,
                user_id: BigInt(assigneeId),
                status: 'assigned',
                updated_at: new Date(),
              },
            });
            await tx.task_assignment_logs.create({
              data: {
                task_id: id,
                user_id: BigInt(assigneeId),
                started_at: startedAt,
                ended_at: null,
                notes: assignmentNotes !== undefined ? assignmentNotes || null : null,
                assigned_by: actor.userId,
              },
            });
          }
        }
      }

      return task;
    });
    return res.status(200).json({ success: true, data: { id: String(updated.id), status: updated.status ?? '' } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.delete('/tasks/instances/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const adminRow = await prismaClient.company_admin.findFirst({
      where: { user_id: actor.userId, company_id: actor.companyId, is_deleted: { not: true } },
      select: { id: true },
    });
    const isAdmin = Boolean(adminRow);

    if (!isAdmin && actor.systemrole !== 'supervisor') {
      return res.status(403).json({ success: false, error: 'Forbidden: admins and supervisors only' });
    }

    const id = BigInt(String(req.params.id));

    const assignmentWhere = isAdmin ? undefined : actor.supervisedDepartmentIds.length > 0
      ? { users: { user_group: { some: { group_id: { in: actor.supervisedDepartmentIds } } } } }
      : { user_id: BigInt(0) };

    const existing = await prismaClient.tasks.findFirst({
      where: { 
        id, 
        task_templates: { company_id: actor.companyId },
        ...(assignmentWhere ? { task_assignments: { some: assignmentWhere } } : {})
      },
      select: { id: true },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Task not found or you do not have permission to delete it' });
    }

    await prismaClient.$transaction(async (tx) => {
      await tx.task_assignment_logs.deleteMany({ where: { task_id: id } });
      await tx.task_assignments.deleteMany({ where: { task_id: id } });
      await tx.task_completion_logs.deleteMany({ where: { task_id: id } });
      await tx.tasks.delete({ where: { id } });
    });

    return res.status(200).json({ success: true, data: { id: String(id) } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.patch('/inventory/items/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const id = String(req.params.id);
    const body = req.body as Record<string, unknown>;
    const existing = await prismaClient.inventory_items.findFirst({
      where: { id, inventory_templates: { company_id: actor.companyId } },
      include: { inventory_templates: true },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Inventory item not found' });
    }

    const itemName = body.itemName !== undefined ? String(body.itemName ?? '').trim() : undefined;
    const formData = body.formData && typeof body.formData === 'object' ? (body.formData as Record<string, unknown>) : undefined;
    const paymentInfo = body.paymentInfo && typeof body.paymentInfo === 'object' ? (body.paymentInfo as Prisma.InputJsonValue) : undefined;
    const userId = body.userId === undefined ? undefined : String(body.userId ?? '').trim();
    const assignmentNotes =
      body.assignmentNotes === undefined ? undefined : String(body.assignmentNotes ?? '').trim();
    const assignmentStartAt =
      parseDateInputStartUtc(body.assignmentStartAt) ?? parseOptionalIsoDate(body.assignmentStartAt);
    const assignmentEndedAt =
      parseDateInputEndUtc(body.assignmentEndedAt) ?? parseOptionalIsoDate(body.assignmentEndedAt);
    const rentStartProvided = Object.prototype.hasOwnProperty.call(body, 'rentStartAt');
    const rentEndProvided = Object.prototype.hasOwnProperty.call(body, 'rentEndAt');
    const rentStartParsed = rentStartProvided
      ? parseDateInputStartUtc(body.rentStartAt) ?? parseOptionalIsoDate(body.rentStartAt)
      : undefined;
    const rentEndParsed = rentEndProvided
      ? body.rentEndAt === null || String(body.rentEndAt ?? '').trim() === ''
        ? null
        : parseDateInputEndUtc(body.rentEndAt) ?? parseOptionalIsoDate(body.rentEndAt)
      : undefined;

    await prismaClient.$transaction(async (tx) => {
      const rentable = Boolean(existing.inventory_templates?.is_rentable);
      const currentAssign = await tx.user_inventory.findFirst({
        where: { inventory_item_id: id },
        select: { user_id: true },
      });
      const currentId = currentAssign?.user_id != null ? String(currentAssign.user_id) : '';

      const currentData = parsePaymentInfoRecord(existing.data);
      let mergedData: Record<string, unknown> = {
        ...currentData,
        ...(formData ?? {}),
        ...(itemName !== undefined ? { itemName: itemName || existing.inventory_templates?.name || 'Item' } : {}),
      };

      if (rentable && userId === undefined && (rentStartProvided || rentEndProvided)) {
        const prev =
          mergedData.pendingRentCharge && typeof mergedData.pendingRentCharge === 'object'
            ? (mergedData.pendingRentCharge as Record<string, unknown>)
            : {};
        mergedData.pendingRentCharge = {
          rentStartAt: rentStartProvided
            ? rentStartParsed
              ? rentStartParsed.toISOString()
              : null
            : (prev.rentStartAt as string | undefined) ?? null,
          rentEndAt: rentEndProvided
            ? rentEndParsed
              ? rentEndParsed.toISOString()
              : null
            : (prev.rentEndAt as string | undefined) ?? null,
        };
      }

      const nextId = userId !== undefined ? (userId ? userId : '') : undefined;
      const assigningFirst = userId !== undefined && currentId === '' && nextId !== '';
      const pendingForNewAssign = readPendingRentCharge(mergedData);

      if (assigningFirst) {
        delete mergedData.pendingRentCharge;
      }

      const shouldUpdateData =
        formData !== undefined ||
        itemName !== undefined ||
        (rentable && userId === undefined && (rentStartProvided || rentEndProvided)) ||
        assigningFirst;

      await tx.inventory_items.update({
        where: { id },
        data: {
          ...(body.status !== undefined ? { status: String(body.status ?? '') } : {}),
          ...(shouldUpdateData ? { data: mergedData as Prisma.InputJsonValue } : {}),
          ...(paymentInfo !== undefined ? { payment_info: paymentInfo } : {}),
          updated_at: new Date(),
        },
      });

      if (userId !== undefined) {
        const nextIdStr = userId ? userId : '';
        if (currentId !== nextIdStr) {
          const endPreviousAt = assignmentEndedAt ?? new Date();
          await tx.inventory_assignment_logs.updateMany({
            where: { inventory_item_id: id, ended_at: null },
            data: { ended_at: endPreviousAt },
          });

          await tx.user_inventory.deleteMany({ where: { inventory_item_id: id } });
          if (userId) {
            const startedAt = assignmentStartAt ?? new Date();
            let rentalStartAt = rentStartParsed ?? assignmentStartAt ?? pendingForNewAssign?.rentStartAt ?? new Date();
            let rentalEndAt: Date | null;
            if (rentEndProvided) rentalEndAt = rentEndParsed ?? null;
            else rentalEndAt = pendingForNewAssign?.rentEndAt ?? null;

            await tx.user_inventory.create({
              data: {
                inventory_item_id: id,
                user_id: BigInt(userId),
              },
            });
            await tx.inventory_assignment_logs.create({
              data: {
                inventory_item_id: id,
                user_id: BigInt(userId),
                started_at: startedAt,
                ended_at: null,
                rental_start_at: rentalStartAt,
                rental_end_at: rentalEndAt,
                notes: assignmentNotes !== undefined ? assignmentNotes || null : null,
                assigned_by: actor.userId,
              },
            });
          }
        } else if (rentable && (rentStartProvided || rentEndProvided)) {
          const openLog = await tx.inventory_assignment_logs.findFirst({
            where: { inventory_item_id: id, ended_at: null },
          });
          if (openLog) {
            await tx.inventory_assignment_logs.update({
              where: { id: openLog.id },
              data: {
                ...(rentStartProvided && rentStartParsed ? { rental_start_at: rentStartParsed } : {}),
                ...(rentEndProvided ? { rental_end_at: rentEndParsed } : {}),
              },
            });
          }
        }
      }

      const nextPayment = paymentInfo !== undefined ? paymentInfo : existing.payment_info;
      const activeAssignment = (await tx.user_inventory.findFirst({
        where: { inventory_item_id: id },
        select: { user_id: true },
      }))?.user_id ?? null;

      const openForSync = await tx.inventory_assignment_logs.findFirst({
        where: { inventory_item_id: id, ended_at: null },
        orderBy: { started_at: 'desc' },
      });

      await syncInventoryRentalDeduction(tx, {
        companyId: actor.companyId,
        userId: activeAssignment,
        inventoryItemId: id,
        templateName: existing.inventory_templates?.name ?? 'Inventory item',
        paymentInfo: nextPayment,
        rentable,
        rentalStartAt: openForSync?.rental_start_at ?? null,
        rentalEndAt: openForSync?.rental_end_at ?? null,
      });
    });

    return res.status(200).json({ success: true, data: { id } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.delete('/inventory/items/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const id = String(req.params.id);
    const existing = await prismaClient.inventory_items.findFirst({
      where: { id, inventory_templates: { company_id: actor.companyId } },
      select: { id: true },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Inventory item not found' });
    }

    await prismaClient.$transaction(async (tx) => {
      await tx.inventory_pay_deductions.deleteMany({ where: { source_type: 'inventory_rental', source_id: id } });
      await tx.inventory_assignment_logs.deleteMany({ where: { inventory_item_id: id } });
      await tx.user_inventory.deleteMany({ where: { inventory_item_id: id } });
      await tx.inventory_items.delete({ where: { id } });
    });

    return res.status(200).json({ success: true, data: { id } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

// ─── Specific task POST route (MUST be before POST /:kind catch-all) ─────────

router.post('/tasks/:templateId/instances', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const templateId = Number(req.params.templateId);
    const body = req.body as Record<string, unknown>;

    const template = await prismaClient.task_templates.findFirst({
      where: { id: templateId, company_id: actor.companyId },
    });
    if (!template) {
      return res.status(404).json({ success: false, error: 'Task template not found' });
    }

    const title = String(body.title ?? '').trim() || String(template.name ?? 'Task');
    const assigneeId = String(body.assigneeId ?? '').trim();
    if (!assigneeId) {
      return res.status(400).json({ success: false, error: 'Assignee is required' });
    }

    const scheduling =
      body.scheduling && typeof body.scheduling === 'object' ? (body.scheduling as Prisma.InputJsonValue) : {};
    const payment = body.payment && typeof body.payment === 'object' ? (body.payment as Prisma.InputJsonValue) : {};
    const customFieldData =
      body.customFieldData && typeof body.customFieldData === 'object' ? (body.customFieldData as Prisma.InputJsonValue) : {};

    const schedulingRecord = body.scheduling && typeof body.scheduling === 'object' ? (body.scheduling as Record<string, unknown>) : {};
    const startDateRaw = String(schedulingRecord.startDate ?? '').trim();
    const timeRaw = String(schedulingRecord.time ?? '').trim();
    const scheduledAt =
      startDateRaw
        ? new Date(timeRaw ? `${startDateRaw}T${timeRaw}:00` : `${startDateRaw}T00:00:00`)
        : new Date();

    const assignmentNotesCreate = String(body.assignmentNotes ?? '').trim();
    const assignmentStartAtCreate = parseOptionalIsoDate(body.assignmentStartAt);

    const created = await prismaClient.$transaction(async (tx) => {
      const task = await tx.tasks.create({
        data: {
          template_id: template.id,
          title,
          description: template.description ?? null,
          status: String(body.status ?? 'assigned'),
          priority: String(body.priority ?? 'medium'),
          due_date: scheduledAt,
          scheduled_at: scheduledAt,
          recurrence_sequence: BigInt(1),
          is_recurring_instance: false,
          data: customFieldData,
          scheduling_config: scheduling,
          payment_info:
            Object.keys(payment as object).length > 0
              ? payment
              : ((template.default_payment as Prisma.InputJsonValue | null) ?? Prisma.JsonNull),
          template_config: {
            templateName: template.name,
            completionRequirements: template.completion_requirements ?? Prisma.JsonNull,
          } as Prisma.InputJsonValue,
        },
      });

      await tx.task_assignments.create({
        data: {
          task_id: task.id,
          user_id: BigInt(assigneeId),
          status: 'assigned',
          updated_at: new Date(),
        },
      });

      await tx.task_assignment_logs.create({
        data: {
          task_id: task.id,
          user_id: BigInt(assigneeId),
          started_at: assignmentStartAtCreate ?? new Date(),
          ended_at: null,
          notes: assignmentNotesCreate || null,
          assigned_by: actor.userId,
        },
      });

      return task;
    });

    return res.status(201).json({
      success: true,
      data: { id: String(created.id), title, templateId: String(template.id) },
    });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

// ─── Generic POST /:kind ──────────────────────────────────────────────────────

router.post('/:kind', requireSupabaseAuth, async (req: Request, res: Response) => {

  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as Record<string, unknown>;

    if (kind === 'users') {
      const emailRaw = String(body.email ?? '').trim();
      const role = String(body.role ?? 'employee') as 'admin' | 'supervisor' | 'accountant' | 'employee';
      const inviteTagsPayload = {
        roles: parseTagField(body.tagRoles),
        rosters: parseTagField(body.tagRosters),
        groups: parseTagField(body.tagGroups),
        tasks: parseTagField(body.tagTasks),
        inventory: parseTagField(body.tagInventory),
        other: parseTagField(body.tagOther),
      };

      const existingAccount = await prismaClient.users.findFirst({
        where: { email: { equals: emailRaw.toLowerCase(), mode: 'insensitive' } },
        select: { id: true },
      });

      const data = existingAccount
        ? await authService.inviteExistingUserToCompany({
          actorEmail: actor.email,
          companyId: actor.companyId,
          firstName: String(body.firstName ?? '').trim(),
          middleName: String(body.middleName ?? '').trim() || undefined,
          lastName: String(body.lastName ?? '').trim(),
          email: emailRaw,
          role,
          phoneNumber: String(body.phoneNumber ?? '').trim() || undefined,
          inviteTags: inviteTagsPayload,
        })
        : await authService.createTeamUser({
          actorEmail: actor.email,
          companyId: actor.companyId,
          firstName: String(body.firstName ?? '').trim(),
          middleName: String(body.middleName ?? '').trim() || undefined,
          lastName: String(body.lastName ?? '').trim(),
          email: emailRaw,
          password: String(body.password ?? '').trim(),
          role,
          phoneNumber: String(body.phoneNumber ?? '').trim() || undefined,
          inviteTags: inviteTagsPayload,
        });

      const assignedRoleInfo = await assignRolesToUserByNames(
        actor.companyId,
        BigInt(data.userId),
        parseTagField(body.tagRoles)
      );

      const inviteMode = 'inviteMode' in data ? data.inviteMode : 'new_user';

      return res.status(201).json({
        success: true,
        data: {
          id: String(data.userId),
          name: `${body.firstName ?? ''} ${body.lastName ?? ''}`.trim(),
          inviteId: String(data.inviteId),
          inviteEmail: data.inviteEmail ?? '',
          invitePhone: data.invitePhone ?? '',
          inviteStatus: data.inviteStatus ?? '',
          inviteTags: data.inviteTags ?? inviteTagsPayload,
          inviteMode,
          assignedRoleCount: assignedRoleInfo.assignedRoleCount,
          assignedDocumentCount: assignedRoleInfo.assignedDocumentCount,
          pendingTrainingCount: assignedRoleInfo.pendingTrainingCount,
        },
      });
    }

    const name = String(body.name ?? '').trim();
    if (!name) return res.status(400).json({ success: false, error: 'name is required' });
    const details = String(body.details ?? '').trim() || null;
    const status = normalizeStatus(String(body.status ?? 'start'));
    const groupTags = parseTagField(body.groupTags);
    const assignmentOption = String(body.assignmentOption ?? 'manual').trim() || 'manual';

    const roleDocumentIds = parseTagField(body.roleDocumentIds);
    const roleTrainingIds = parseTagField(body.roleTrainingIds);
    const roleOtherTags = parseTagField(body.roleOtherTags);
    const rosterBlocks = parseRosterBlocks(body.blocks);
    const systemRole = typeof body.systemRole === 'string' ? body.systemRole.trim() || null : null;
    const mobileAccess = body.mobileAccess !== undefined ? Boolean(body.mobileAccess) : true;
    const requiresCompliance = body.requiresCompliance !== undefined ? Boolean(body.requiresCompliance) : true;
    const data =
      kind === 'roles'
        ? await prismaClient.roles.create({
          data: {
            company_id: actor.companyId,
            name,
            details,
            status,
            system_role: systemRole,
            mobile_access: mobileAccess,
            requires_compliance: requiresCompliance,
            updated_at: new Date(),
          },
        })
        : kind === 'groups'
          ? await prismaClient.groups.create({
            data: {
              company_id: actor.companyId,
              name,
              details: encodeGroupDetailsMeta(details, groupTags, assignmentOption),
              status,
              updated_at: new Date(),
            },
          })
          : kind === 'rosters'
            ? await (async () => {
              const sourceRosterTemplateId = String(body.sourceRosterTemplateId ?? '').trim();
              if (sourceRosterTemplateId) {
                const source = await prismaClient.roster_templates.findFirst({
                  where: { id: sourceRosterTemplateId, global: true },
                  include: { roster_blocks: true },
                });
                if (!source) {
                  throw new Error('WhiteFleet roster template not found');
                }

                const created = await prismaClient.roster_templates.create({
                  data: {
                    company_id: actor.companyId,
                    name: String(body.name ?? source.name).trim() || source.name,
                    code: String(body.code ?? source.code ?? '').trim() || source.code,
                    description: String(body.details ?? source.description ?? '').trim() || source.description,
                    location: String(body.location ?? source.location ?? '').trim() || source.location,
                    location_type: String(body.locationType ?? source.location_type ?? 'none'),
                    location_json:
                      body.locationGeo !== undefined
                        ? ((body.locationGeo as Prisma.InputJsonValue | null) ?? Prisma.JsonNull)
                        : ((source.location_json as Prisma.InputJsonValue | null) ?? Prisma.JsonNull),
                    day_start: parseRosterTime(body.shiftTimes && typeof body.shiftTimes === 'object' ? (body.shiftTimes as Record<string, unknown>).dayStart : null) ?? source.day_start,
                    day_end: parseRosterTime(body.shiftTimes && typeof body.shiftTimes === 'object' ? (body.shiftTimes as Record<string, unknown>).dayEnd : null) ?? source.day_end,
                    night_start: parseRosterTime(body.shiftTimes && typeof body.shiftTimes === 'object' ? (body.shiftTimes as Record<string, unknown>).nightStart : null) ?? source.night_start,
                    night_end: parseRosterTime(body.shiftTimes && typeof body.shiftTimes === 'object' ? (body.shiftTimes as Record<string, unknown>).nightEnd : null) ?? source.night_end,
                    early_offset_minutes:
                      body.shiftTimes && typeof body.shiftTimes === 'object'
                        ? BigInt(Number((body.shiftTimes as Record<string, unknown>).earlyOffset ?? 60))
                        : source.early_offset_minutes,
                    is_active: status === 'start',
                    global: false,
                    updated_at: new Date(),
                  },
                });

                const copiedBlocks = rosterBlocks.length
                  ? rosterBlocks
                  : source.roster_blocks
                    .slice()
                    .sort((a, b) => Number(a.sort_order ?? 0n) - Number(b.sort_order ?? 0n))
                    .map((block, index) => ({
                      name: block.block_name ?? `Block ${index + 1}`,
                      days: block.pattern.length,
                      pattern: block.pattern,
                    }));
                await syncRosterBlocks(created.id, copiedBlocks);
                return created;
              }

              const shiftTimes = (body.shiftTimes as Record<string, unknown> | undefined) ?? {};
              const cycleStartDate = typeof body.cycleStartDate === 'string' && body.cycleStartDate.trim()
                ? body.cycleStartDate.trim()
                : null;
              const baseLocationGeo = (body.locationGeo as Record<string, unknown> | null | undefined) ?? null;
              const mergedLocationGeo: Prisma.InputJsonValue | typeof Prisma.JsonNull = baseLocationGeo
                ? { ...baseLocationGeo, ...(cycleStartDate ? { cycleStartDate } : {}) } as Prisma.InputJsonValue
                : cycleStartDate
                  ? { cycleStartDate } as Prisma.InputJsonValue
                  : Prisma.JsonNull;
              const created = await prismaClient.roster_templates.create({
                data: {
                  company_id: actor.companyId,
                  name,
                  code: String(body.code ?? '').trim() || null,
                  description: details,
                  location: String(body.location ?? '').trim() || '',
                  location_type: String(body.locationType ?? 'none'),
                  location_json: mergedLocationGeo,
                  day_start: parseRosterTime(shiftTimes.dayStart),
                  day_end: parseRosterTime(shiftTimes.dayEnd),
                  night_start: parseRosterTime(shiftTimes.nightStart),
                  night_end: parseRosterTime(shiftTimes.nightEnd),
                  early_offset_minutes: BigInt(Number(shiftTimes.earlyOffset ?? 60)),
                  is_active: status === 'start',
                  global: false,
                  updated_at: new Date(),
                },
              });
              await syncRosterBlocks(created.id, rosterBlocks);
              return created;
            })()
            : kind === 'tasks'
              ? await prismaClient.task_templates.create({
                data: {
                  company_id: actor.companyId,
                  name,
                  description: details,
                  completion_requirements: parseJsonObject(body.completion),
                  custom_fields: parseJsonArray(body.customFields),
                  status,
                  type: String(body.type ?? 'general'),
                  default_payment: parseJsonObject(body.defaultPayment),
                  updated_at: new Date(),
                },
              })
              : await prismaClient.inventory_templates.create({
                data: {
                  company_id: actor.companyId,
                  name,
                  status,
                  is_rentable: Boolean(body.isRentable),
                  category: normalizeAssetCategory(body.category),
                  default_payment: parseJsonObject(body.defaultPayment),
                  data: {
                    fields: Array.isArray(body.customFields) ? body.customFields : [],
                  } as Prisma.InputJsonValue,
                },
              });

    if (kind === 'roles') {
      await syncRoleRequirements(String((data as { id: string | bigint | number }).id), actor.companyId, {
        documentIds: roleDocumentIds,
        trainingIds: roleTrainingIds,
        otherTags: roleOtherTags,
      });
    }

    if (kind === 'groups') {
      await syncResourceGroupChatRoom(prismaClient, {
        groupId: String((data as { id: string }).id),
        companyId: actor.companyId,
      });
    }

    return res.status(201).json({ success: true, data: { id: String((data as { id: string | bigint | number }).id), name } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

router.patch('/:kind/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as Record<string, unknown>;
    if (kind === 'users') {
      const userId = BigInt(String(req.params.id));
      const target = await prismaClient.users.findUnique({
        where: { id: userId },
        include: {
          user_details: {
            where: { company_id: actor.companyId },
            orderBy: { created_at: 'desc' },
          },
          user_company_memberships: {
            where: { company_id: actor.companyId },
          },
        },
      });
      if (!target || target.user_details.length === 0) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }
      const detail = target.user_details[0];
      const nextRole = body.role !== undefined ? String(body.role) as 'admin' | 'supervisor' | 'accountant' | 'employee' : undefined;
      const nextStatus = body.status !== undefined ? String(body.status).toLowerCase() : undefined;

      await prismaClient.$transaction(async (tx) => {
        await tx.users.update({
          where: { id: userId },
          data: {
            ...(body.firstName !== undefined ? { first_name: String(body.firstName).trim() } : {}),
            ...(body.lastName !== undefined ? { last_name: String(body.lastName).trim() } : {}),
            ...(body.middleName !== undefined ? { middle_name: String(body.middleName).trim() || null } : {}),
            ...(body.email !== undefined ? { email: String(body.email).trim().toLowerCase() } : {}),
          },
        });

        await tx.user_details.update({
          where: { id: detail.id },
          data: {
            ...(body.phoneNumber !== undefined ? { phone_number: String(body.phoneNumber).trim() || null } : {}),
            ...(body.jobType !== undefined ? { job_type: String(body.jobType).trim() || null } : {}),
            ...(nextRole !== undefined ? { systemrole: nextRole } : {}),
            ...(nextStatus !== undefined ? { status: nextStatus } : {}),
          },
        });

        const existingAdmin = await tx.company_admin.findFirst({
          where: { company_id: actor.companyId, user_id: userId },
        });

        if (nextRole === 'admin') {
          if (existingAdmin) {
            await tx.company_admin.update({
              where: { id: existingAdmin.id },
              data: { is_deleted: false, deleted_at: null },
            });
          } else {
            await tx.company_admin.create({
              data: { company_id: actor.companyId, user_id: userId, is_deleted: false },
            });
          }
        } else if (existingAdmin) {
          await tx.company_admin.update({
            where: { id: existingAdmin.id },
            data: { is_deleted: true, deleted_at: new Date() },
          });
        }

        const membership = target.user_company_memberships[0];
        if (membership) {
          await tx.user_company_memberships.update({
            where: { id: membership.id },
            data:
              nextStatus === 'inactive'
                ? { status: 'released', ended_at: new Date() }
                : { status: 'active', ended_at: null },
          });
        }
      });

      if (nextRole !== undefined) {
        const groupRows = await prismaClient.groups.findMany({
          where: { company_id: actor.companyId },
          select: { id: true },
        });
        for (const g of groupRows) {
          await syncResourceGroupChatRoom(prismaClient, { groupId: g.id, companyId: actor.companyId });
        }
      }

      return res.status(200).json({ success: true, data: { id: String(userId) } });
    }
    const name = body.name !== undefined ? String(body.name).trim() : undefined;
    const details = body.details !== undefined ? String(body.details).trim() || null : undefined;
    const status = body.status !== undefined ? normalizeStatus(String(body.status)) : undefined;
    const groupTags = body.groupTags !== undefined ? parseTagField(body.groupTags) : undefined;
    const assignmentOption = body.assignmentOption !== undefined ? String(body.assignmentOption).trim() || 'manual' : undefined;
    const leaderIds = body.leaderIds !== undefined ? parseBigIntIds(body.leaderIds) : undefined;
    const memberIds = body.memberIds !== undefined ? parseBigIntIds(body.memberIds) : undefined;

    const roleDocumentIds = body.roleDocumentIds !== undefined ? parseTagField(body.roleDocumentIds) : undefined;
    const roleTrainingIds = body.roleTrainingIds !== undefined ? parseTagField(body.roleTrainingIds) : undefined;
    const roleOtherTags = body.roleOtherTags !== undefined ? parseTagField(body.roleOtherTags) : undefined;
    const rosterBlocks = body.blocks !== undefined ? parseRosterBlocks(body.blocks) : undefined;

    if (kind === 'tasks') {
      const tid = Number(req.params.id);
      const owned = await prismaClient.task_templates.findFirst({
        where: { id: tid, company_id: actor.companyId, global: false },
        select: { id: true },
      });
      if (!owned) {
        return res.status(404).json({ success: false, error: 'Task template not found' });
      }
    }
    if (kind === 'inventory') {
      const iid = String(req.params.id);
      const ownedInv = await prismaClient.inventory_templates.findFirst({
        where: { id: iid, company_id: actor.companyId, global: false },
        select: { id: true },
      });
      if (!ownedInv) {
        return res.status(404).json({ success: false, error: 'Inventory template not found' });
      }
    }
    const patchSystemRole = body.systemRole !== undefined ? (typeof body.systemRole === 'string' ? body.systemRole.trim() || null : null) : undefined;
    const patchMobileAccess = body.mobileAccess !== undefined ? Boolean(body.mobileAccess) : undefined;
    const patchRequiresCompliance = body.requiresCompliance !== undefined ? Boolean(body.requiresCompliance) : undefined;

    if (kind === 'roles') {
      const roleId = String(req.params.id);
      const role = await prismaClient.roles.findFirst({
        where: { id: roleId, company_id: actor.companyId }
      });
      if (!role) {
        return res.status(404).json({ success: false, error: 'Role not found' });
      }
      if (role.is_system && (name !== undefined || status !== undefined || details !== undefined)) {
        return res.status(403).json({ success: false, error: 'Default system designations cannot be modified or disabled.' });
      }
    }

    const data =
      kind === 'roles'
        ? await prismaClient.roles.update({
          where: { id: String(req.params.id) },
          data: {
            ...(name !== undefined ? { name } : {}),
            ...(details !== undefined ? { details } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(patchSystemRole !== undefined ? { system_role: patchSystemRole } : {}),
            ...(patchMobileAccess !== undefined ? { mobile_access: patchMobileAccess } : {}),
            ...(patchRequiresCompliance !== undefined ? { requires_compliance: patchRequiresCompliance } : {}),
            updated_at: new Date(),
          },
        })
        : kind === 'groups'
          ? await (async () => {
            const groupId = String(req.params.id);
            const existing = await prismaClient.groups.findUnique({
              where: { id: groupId },
              select: { details: true },
            });
            const currentMeta = parseGroupDetailsMeta(existing?.details ?? '');
            const updated = await prismaClient.groups.update({
              where: { id: groupId },
              data: {
                ...(name !== undefined ? { name } : {}),
                ...(
                  details !== undefined || groupTags !== undefined || assignmentOption !== undefined
                    ? {
                      details: encodeGroupDetailsMeta(
                        details !== undefined ? details : currentMeta.notes,
                        groupTags ?? currentMeta.tags,
                        assignmentOption ?? currentMeta.assignmentOption
                      ),
                    }
                    : {}
                ),
                ...(status !== undefined ? { status } : {}),
                updated_at: new Date(),
              },
            });

            if (leaderIds !== undefined || memberIds !== undefined) {
              const allUserIds = Array.from(
                new Set([...(leaderIds ?? []), ...(memberIds ?? [])].map((id) => String(id)))
              ).map((id) => BigInt(id));
              const leaderSet = new Set((leaderIds ?? []).map((id) => String(id)));

              await prismaClient.user_group.deleteMany({ where: { group_id: groupId } });

              if (allUserIds.length > 0) {
                await prismaClient.user_group.createMany({
                  data: allUserIds.map((userId) => ({
                    group_id: groupId,
                    user_id: userId,
                    role: leaderSet.has(String(userId)) ? 'supervisor' : 'employee',
                  })),
                });
              }
            }

            return updated;
          })()
          : kind === 'rosters'
            ? await (async () => {
              // Merge cycleStartDate into location_json without losing existing geo data
              let locationJsonUpdate: Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined = undefined;
              if (body.locationGeo !== undefined || body.cycleStartDate !== undefined) {
                const existingGeo = body.locationGeo !== undefined
                  ? (body.locationGeo as Record<string, unknown> | null)
                  : null;
                const cycleStart = typeof body.cycleStartDate === 'string' && body.cycleStartDate.trim()
                  ? body.cycleStartDate.trim()
                  : null;
                if (existingGeo || cycleStart) {
                  locationJsonUpdate = { ...(existingGeo ?? {}), ...(cycleStart ? { cycleStartDate: cycleStart } : {}) } as Prisma.InputJsonValue;
                } else {
                  locationJsonUpdate = Prisma.JsonNull;
                }
              }
              return await prismaClient.roster_templates.update({
                where: { id: String(req.params.id) },
                data: {
                  ...(name !== undefined ? { name } : {}),
                  ...(details !== undefined ? { description: details } : {}),
                  ...(status !== undefined ? { is_active: status === 'start' } : {}),
                  ...(body.code !== undefined ? { code: String(body.code).trim() || null } : {}),
                  ...(body.location !== undefined ? { location: String(body.location).trim() || '' } : {}),
                  ...(body.locationType !== undefined ? { location_type: String(body.locationType) } : {}),
                  ...(locationJsonUpdate !== undefined ? { location_json: locationJsonUpdate } : {}),
                  ...(body.shiftTimes && typeof body.shiftTimes === 'object'
                    ? {
                      day_start: parseRosterTime((body.shiftTimes as Record<string, unknown>).dayStart),
                      day_end: parseRosterTime((body.shiftTimes as Record<string, unknown>).dayEnd),
                      night_start: parseRosterTime((body.shiftTimes as Record<string, unknown>).nightStart),
                      night_end: parseRosterTime((body.shiftTimes as Record<string, unknown>).nightEnd),
                      early_offset_minutes: BigInt(Number((body.shiftTimes as Record<string, unknown>).earlyOffset ?? 60)),
                    }
                    : {}),
                  updated_at: new Date(),
                },
              });
            })()
            : kind === 'tasks'
              ? await prismaClient.task_templates.update({
                where: { id: Number(req.params.id) },
                data: {
                  ...(name !== undefined ? { name } : {}),
                  ...(details !== undefined ? { description: details } : {}),
                  ...(body.completion !== undefined ? { completion_requirements: parseJsonObject(body.completion) } : {}),
                  ...(body.customFields !== undefined ? { custom_fields: parseJsonArray(body.customFields) } : {}),
                  ...(status !== undefined ? { status } : {}),
                  ...(body.type !== undefined ? { type: String(body.type) } : {}),
                  ...(body.defaultPayment !== undefined ? { default_payment: parseJsonObject(body.defaultPayment) } : {}),
                  updated_at: new Date(),
                },
              })
              : await prismaClient.inventory_templates.update({
                where: { id: String(req.params.id) },
                data: {
                  ...(name !== undefined ? { name } : {}),
                  ...(status !== undefined ? { status } : {}),
                  ...(body.isRentable !== undefined ? { is_rentable: Boolean(body.isRentable) } : {}),
                  ...(body.category !== undefined ? { category: normalizeAssetCategory(body.category) } : {}),
                  ...(body.defaultPayment !== undefined ? { default_payment: parseJsonObject(body.defaultPayment) } : {}),
                  ...(body.customFields !== undefined
                    ? {
                      data: {
                        fields: Array.isArray(body.customFields) ? body.customFields : [],
                      } as Prisma.InputJsonValue,
                    }
                    : {}),
                },
              });

    if (kind === 'roles' && (roleDocumentIds !== undefined || roleTrainingIds !== undefined || roleOtherTags !== undefined)) {
      await syncRoleRequirements(String(req.params.id), actor.companyId, {
        documentIds: roleDocumentIds ?? [],
        trainingIds: roleTrainingIds ?? [],
        otherTags: roleOtherTags ?? [],
      });
    }
    if (kind === 'rosters' && rosterBlocks !== undefined) {
      await syncRosterBlocks(String(req.params.id), rosterBlocks);
    }

    if (kind === 'groups') {
      await syncResourceGroupChatRoom(prismaClient, {
        groupId: String(req.params.id),
        companyId: actor.companyId,
      });
    }

    return res.status(200).json({ success: true, data: { id: String((data as { id: string | bigint | number }).id) } });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

router.delete('/:kind/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const kind = parseKind(String(req.params.kind));
    const actor = await resolveActorAsCompanyAdmin(req);
    const id = String(req.params.id);

    if (kind === 'roles') {
      const existing = await prismaClient.roles.findFirst({
        where: { id, company_id: actor.companyId },
        select: { id: true, is_system: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Role not found' });
      }
      if (existing.is_system) {
        return res.status(403).json({ success: false, error: 'Default system designations cannot be deleted.' });
      }

      await prismaClient.$transaction(async (tx) => {
        await tx.roles_details.deleteMany({ where: { role_id: id } });
        await tx.user_role.deleteMany({ where: { role_id: id } });
        await tx.roles.delete({ where: { id } });
      });

      return res.status(200).json({ success: true, data: { id } });
    }

    if (kind === 'groups') {
      const existing = await prismaClient.groups.findFirst({
        where: { id, company_id: actor.companyId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Group not found' });
      }

      await deleteResourceGroupChatRoom(prismaClient, { groupId: id, companyId: actor.companyId });

      await prismaClient.$transaction(async (tx) => {
        await tx.user_group.deleteMany({ where: { group_id: id } });
        await tx.groups.delete({ where: { id } });
      });

      return res.status(200).json({ success: true, data: { id } });
    }

    if (kind === 'tasks') {
      const templateId = Number(id);
      const existing = await prismaClient.task_templates.findFirst({
        where: { id: templateId, company_id: actor.companyId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Task template not found' });
      }

      const templateTasks = await prismaClient.tasks.findMany({
        where: { template_id: templateId },
        select: { id: true },
      });
      const taskIds = templateTasks.map((task) => task.id);

      await prismaClient.$transaction(async (tx) => {
        if (taskIds.length > 0) {
          await tx.task_assignments.deleteMany({ where: { task_id: { in: taskIds } } });
          await tx.task_completion_logs.deleteMany({ where: { task_id: { in: taskIds } } });
          await tx.tasks.deleteMany({ where: { id: { in: taskIds } } });
        }
        await tx.task_template_items.deleteMany({ where: { template_id: templateId } });
        await tx.task_templates.delete({ where: { id: templateId } });
      });

      return res.status(200).json({ success: true, data: { id } });
    }

    if (kind === 'inventory') {
      const existing = await prismaClient.inventory_templates.findFirst({
        where: { id, company_id: actor.companyId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Inventory template not found' });
      }

      const inventoryItems = await prismaClient.inventory_items.findMany({
        where: { template_id: id },
        select: { id: true },
      });
      const inventoryItemIds = inventoryItems.map((item) => item.id);

      await prismaClient.$transaction(async (tx) => {
        if (inventoryItemIds.length > 0) {
          await tx.inventory_pay_deductions.deleteMany({ where: { source_type: 'inventory_rental', source_id: { in: inventoryItemIds } } });
          await tx.inventory_assignment_logs.deleteMany({ where: { inventory_item_id: { in: inventoryItemIds } } });
          await tx.user_inventory.deleteMany({ where: { inventory_item_id: { in: inventoryItemIds } } });
          await tx.inventory_items.deleteMany({ where: { id: { in: inventoryItemIds } } });
        }
        await tx.inventory_details.deleteMany({ where: { template_id: id } });
        await tx.inventory_templates.delete({ where: { id } });
      });

      return res.status(200).json({ success: true, data: { id } });
    }

    if (kind === 'rosters') {
      const existing = await prismaClient.roster_templates.findFirst({
        where: { id, company_id: actor.companyId },
        select: { id: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Roster template not found' });
      }
      await prismaClient.$transaction(async (tx) => {
        await tx.roster_blocks.deleteMany({ where: { roster_templates: { id } } });
        await tx.user_roster.deleteMany({ where: { roster_templates: { id } } });
        await tx.roster_templates.delete({ where: { id } });
      });
      return res.status(200).json({ success: true, data: { id } });
    }

    return res.status(400).json({ success: false, error: 'Delete is not supported for this resource yet' });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});
// (POST /tasks/:templateId/instances moved above POST /:kind — see line ~1629)


router.post('/inventory/:templateId/items', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const templateId = String(req.params.templateId);
    const body = req.body as Record<string, unknown>;

    const template = await prismaClient.inventory_templates.findFirst({
      where: { id: templateId, company_id: actor.companyId },
    });
    if (!template) {
      return res.status(404).json({ success: false, error: 'Inventory template not found' });
    }

    const itemName = String(body.itemName ?? '').trim() || String(template.name ?? 'Item');
    const paymentInfo =
      body.paymentInfo && typeof body.paymentInfo === 'object' ? (body.paymentInfo as Prisma.InputJsonValue) : Prisma.JsonNull;
    const rawFormData = body.formData && typeof body.formData === 'object' ? (body.formData as Record<string, unknown>) : {};
    const userId = String(body.userId ?? '').trim();
    const resolvedPaymentInfo =
      paymentInfo !== Prisma.JsonNull ? paymentInfo : ((template.default_payment as Prisma.InputJsonValue | null) ?? Prisma.JsonNull);

    const assignmentStartAt =
      parseDateInputStartUtc(body.assignmentStartAt) ?? parseOptionalIsoDate(body.assignmentStartAt);
    const rentStartProvided = Object.prototype.hasOwnProperty.call(body, 'rentStartAt');
    const rentEndProvided = Object.prototype.hasOwnProperty.call(body, 'rentEndAt');
    const rentStartParsed = rentStartProvided
      ? parseDateInputStartUtc(body.rentStartAt) ?? parseOptionalIsoDate(body.rentStartAt)
      : undefined;
    const rentEndParsed = rentEndProvided
      ? body.rentEndAt === null || String(body.rentEndAt ?? '').trim() === ''
        ? null
        : parseDateInputEndUtc(body.rentEndAt) ?? parseOptionalIsoDate(body.rentEndAt)
      : null;
    const assignmentNotesCreate = String(body.assignmentNotes ?? '').trim();

    const created = await prismaClient.$transaction(async (tx) => {
      const itemData: Record<string, unknown> = { itemName, ...rawFormData };
      if (
        !userId &&
        Boolean(template.is_rentable) &&
        (rentStartParsed != null || rentEndProvided)
      ) {
        itemData.pendingRentCharge = {
          rentStartAt: rentStartParsed ? rentStartParsed.toISOString() : null,
          rentEndAt: rentEndProvided ? (rentEndParsed ? rentEndParsed.toISOString() : null) : null,
        };
      }

      const item = await tx.inventory_items.create({
        data: {
          template_id: template.id,
          data: itemData as Prisma.InputJsonValue,
          payment_info: resolvedPaymentInfo,
          status: 'active',
          updated_at: new Date(),
        },
      });

      if (userId) {
        const startedAt = assignmentStartAt ?? new Date();
        const rentalStartAt = rentStartParsed ?? startedAt;
        const rentalEndAt = rentEndProvided ? rentEndParsed : null;

        await tx.user_inventory.create({
          data: {
            inventory_item_id: item.id,
            user_id: BigInt(userId),
          },
        });

        await tx.inventory_assignment_logs.create({
          data: {
            inventory_item_id: item.id,
            user_id: BigInt(userId),
            started_at: startedAt,
            ended_at: null,
            rental_start_at: rentalStartAt,
            rental_end_at: rentalEndAt,
            notes: assignmentNotesCreate || null,
            assigned_by: actor.userId,
          },
        });
      }

      const openForSync = userId
        ? await tx.inventory_assignment_logs.findFirst({
          where: { inventory_item_id: item.id, ended_at: null },
          orderBy: { started_at: 'desc' },
        })
        : null;

      await syncInventoryRentalDeduction(tx, {
        companyId: actor.companyId,
        userId: userId ? BigInt(userId) : null,
        inventoryItemId: item.id,
        templateName: template.name ?? 'Inventory item',
        paymentInfo: resolvedPaymentInfo,
        rentable: Boolean(template.is_rentable),
        rentalStartAt: openForSync?.rental_start_at ?? null,
        rentalEndAt: openForSync?.rental_end_at ?? null,
      });

      return item;
    });

    return res.status(201).json({
      success: true,
      data: { id: created.id, itemName, templateId: template.id },
    });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

// ─── Recurring task engine — manual trigger (admin only) ─────────────────────

router.post('/tasks/engine/run-now', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    await resolveActorAsCompanyAdmin(req);
    const { runNow } = await import('./recurring-task-engine.js');
    runNow().catch((e: unknown) => console.error('[RecurringTaskEngine] manual trigger error:', e));
    return res.status(202).json({ success: true, message: 'Recurring task engine triggered — check server logs.' });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.post('/fork/document', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as { sourceGlobalId?: string };
    const raw = String(body.sourceGlobalId ?? '').trim();
    if (!raw) return res.status(400).json({ success: false, error: 'sourceGlobalId is required' });
    const id = BigInt(raw);
    const data = await forkGlobalDocument(id, actor.companyId);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error instanceof ForkGlobalResourceError) {
      const status = error.code === 'DUPLICATE' ? 409 : error.code === 'NOT_FOUND' ? 404 : 400;
      return res.status(status).json({ success: false, error: error.message, code: error.code });
    }
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.post('/fork/inventory-template', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as { sourceGlobalId?: string };
    const id = String(body.sourceGlobalId ?? '').trim();
    if (!id) return res.status(400).json({ success: false, error: 'sourceGlobalId is required' });
    const data = await forkGlobalInventoryTemplate(id, actor.companyId);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error instanceof ForkGlobalResourceError) {
      const status = error.code === 'DUPLICATE' ? 409 : error.code === 'NOT_FOUND' ? 404 : 400;
      return res.status(status).json({ success: false, error: error.message, code: error.code });
    }
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.post('/fork/task-template', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as { sourceGlobalId?: string | number };
    const raw = body.sourceGlobalId;
    const id = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
    if (!Number.isFinite(id) || id < 1) {
      return res.status(400).json({ success: false, error: 'sourceGlobalId is required' });
    }
    const data = await forkGlobalTaskTemplate(id, actor.companyId);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    if (error instanceof ForkGlobalResourceError) {
      const status = error.code === 'DUPLICATE' ? 409 : error.code === 'NOT_FOUND' ? 404 : 400;
      return res.status(status).json({ success: false, error: error.message, code: error.code });
    }
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});


// ─── Fork a global role template into the company ─────────────────────────────
router.post('/fork/role', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const body = req.body as { sourceRoleId?: string };
    const sourceRoleId = String(body.sourceRoleId ?? '').trim();
    if (!sourceRoleId) {
      return res.status(400).json({ success: false, error: 'sourceRoleId is required' });
    }

    const source = await prismaClient.roles.findFirst({
      where: { id: sourceRoleId, company_id: null },
      include: { roles_details: true },
    });
    if (!source) {
      return res.status(404).json({ success: false, error: 'Global role template not found' });
    }

    const existing = await prismaClient.roles.findFirst({
      where: { company_id: actor.companyId, name: source.name },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({ success: false, error: 'A role with this name already exists in your company', code: 'DUPLICATE' });
    }

    const created = await prismaClient.roles.create({
      data: {
        company_id: actor.companyId,
        name: source.name,
        details: source.details,
        status: source.status,
        updated_at: new Date(),
      },
    });

    await syncRoleRequirements(created.id, actor.companyId, {
      documentIds: source.roles_details
        .filter((d) => d.ref_table === 'document_library' && d.ref_id != null)
        .map((d) => String(d.ref_id)),
      trainingIds: source.roles_details
        .filter((d) => d.ref_table === 'training_library' && d.ref_id != null)
        .map((d) => String(d.ref_id)),
      otherTags: source.roles_details
        .filter((d) => d.ref_table === 'role_other_tag')
        .map((d) => d.ref_name ?? ''),
    });

    return res.status(201).json({ success: true, data: { id: created.id, name: created.name } });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── Roster Worker Assignments ────────────────────────────────────────────────

/** GET /rosters/:id/workers — list workers assigned to a roster */
router.get('/rosters/:id/workers', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActor(req);
    const rosterId = String(req.params.id);
    // Verify roster belongs to this company
    const roster = await prismaClient.roster_templates.findFirst({
      where: { id: rosterId, company_id: actor.companyId },
    });
    if (!roster) return res.status(404).json({ success: false, error: 'Roster not found' });

    const rows = await prismaClient.user_roster.findMany({
      where: { roster_id: rosterId },
      include: {
        users: {
          select: {
            id: true,
            email: true,
            first_name: true,
            last_name: true,
            user_details: { select: { profile_photo: true }, take: 1 },
          },
        },
      },
    });

    const workers = rows.map((r) => {
      const name = [r.users?.first_name, r.users?.last_name].filter(Boolean).join(' ') || r.users?.email || 'Worker';
      return { id: String(r.users?.id ?? r.user_id), name, email: r.users?.email ?? '', profilePhoto: r.users?.user_details?.[0]?.profile_photo ?? null };
    });

    return res.status(200).json({ success: true, data: workers });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

/** POST /rosters/:id/workers — assign a worker to a roster */
router.post('/rosters/:id/workers', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const rosterId = String(req.params.id);
    const userId = String((req.body as Record<string, unknown>).userId ?? '').trim();
    if (!userId) return res.status(400).json({ success: false, error: 'userId is required' });

    const roster = await prismaClient.roster_templates.findFirst({
      where: { id: rosterId, company_id: actor.companyId },
    });
    if (!roster) return res.status(404).json({ success: false, error: 'Roster not found' });

    const existing = await prismaClient.user_roster.findFirst({ where: { roster_id: rosterId, user_id: BigInt(userId) } });
    if (existing) return res.status(409).json({ success: false, error: 'Worker already assigned to this roster' });

    await prismaClient.user_roster.create({ data: { roster_id: rosterId, user_id: BigInt(userId) } });
    return res.status(201).json({ success: true, data: { rosterId, userId } });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

/** DELETE /rosters/:id/workers/:userId — unassign a worker from a roster */
router.delete('/rosters/:id/workers/:userId', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const rosterId = String(req.params.id);
    const userId = String(req.params.userId);

    const roster = await prismaClient.roster_templates.findFirst({
      where: { id: rosterId, company_id: actor.companyId },
    });
    if (!roster) return res.status(404).json({ success: false, error: 'Roster not found' });

    await prismaClient.user_roster.deleteMany({ where: { roster_id: rosterId, user_id: BigInt(userId) } });
    return res.status(200).json({ success: true, data: { rosterId, userId } });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ─── Assign a role to a user (employee) ───────────────────────────────────────

router.post('/users/:id/roles', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));
    const body = req.body as { roleId?: string };
    const roleId = String(body.roleId ?? '').trim();
    if (!roleId) {
      return res.status(400).json({ success: false, error: 'roleId is required' });
    }

    // Verify role belongs to company
    const role = await prismaClient.roles.findFirst({
      where: { id: roleId, company_id: actor.companyId },
      include: { roles_details: true },
    });
    if (!role) {
      return res.status(404).json({ success: false, error: 'Role not found' });
    }

    // Upsert user_role
    const existing = await prismaClient.user_role.findFirst({
      where: { user_id: userId, role_id: roleId },
    });
    if (!existing) {
      await prismaClient.$transaction(async (tx) => {
        await tx.user_role.create({
          data: { user_id: userId, role_id: roleId },
        });

        // Auto-create pending user_documents for any document requirements
        const docIds = role.roles_details
          .filter((d) => d.ref_table === 'document_library' && d.ref_id != null)
          .map((d) => d.ref_id!);

        if (docIds.length > 0) {
          const existingDocs = await tx.user_documents.findMany({
            where: { user_id: userId, document_library_id: { in: docIds } },
            select: { document_library_id: true },
          });
          const existingDocIds = new Set(existingDocs.map((d) => String(d.document_library_id)));
          const toCreate = docIds
            .filter((id) => !existingDocIds.has(String(id)))
            .map((id) => ({ user_id: userId, document_library_id: id, status: 'pending' }));
          if (toCreate.length > 0) {
            await tx.user_documents.createMany({ data: toCreate });
          }
        }
      });
    }

    return res.status(200).json({ success: true, data: { userId: String(userId), roleId } });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── Unassign a role from a user (employee) ───────────────────────────────────
router.delete('/users/:id/roles/:roleId', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));
    const roleId = String(req.params.roleId);

    // Verify role belongs to company
    const role = await prismaClient.roles.findFirst({
      where: { id: roleId, company_id: actor.companyId },
      select: { id: true },
    });
    if (!role) {
      return res.status(404).json({ success: false, error: 'Role not found' });
    }

    await prismaClient.user_role.deleteMany({
      where: { user_id: userId, role_id: roleId },
    });

    return res.status(200).json({ success: true, data: { userId: String(userId), roleId } });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── Get roles assigned to a specific user ────────────────────────────────────
/** GET /users/:id/assets — assets currently assigned to a worker (for the My Team drawer). */
router.get('/users/:id/assets', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId } = await resolveActor(req);
    const userId = BigInt(String(req.params.id));

    const rows = await prismaClient.user_inventory.findMany({
      where: { user_id: userId, inventory_items: { inventory_templates: { company_id: companyId } } },
      orderBy: { created_at: 'desc' },
      include: {
        inventory_items: {
          include: { inventory_templates: { select: { name: true, category: true } } },
        },
      },
    });

    const data = rows
      .filter((r) => r.inventory_items)
      .map((r) => {
        const it = r.inventory_items!;
        const itemData = (it.data && typeof it.data === 'object' ? it.data : {}) as Record<string, unknown>;
        return {
          id: it.id,
          name: String(itemData.itemName ?? it.inventory_templates?.name ?? 'Asset'),
          serial: itemData.serial != null && String(itemData.serial).trim() ? String(itemData.serial) : null,
          category: it.inventory_templates?.category ?? 'other',
          templateName: it.inventory_templates?.name ?? '',
          status: it.status ?? '',
          assignedAt: formatDate(r.created_at),
        };
      });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

/** GET /users/:id/tasks — task instances assigned to a worker (for the My Team drawer). */
router.get('/users/:id/tasks', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId } = await resolveActor(req);
    const userId = BigInt(String(req.params.id));
    const data = await listTaskInstances(companyId, userId, null);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(msg === 'Unauthorized' ? 401 : 400).json({ success: false, error: msg });
  }
});

router.get('/users/:id/roles', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveActorAsCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));

    const userRoles = await prismaClient.user_role.findMany({
      where: { user_id: userId },
      select: { role_id: true },
    });
    const roleIds = userRoles.map((r) => r.role_id).filter((id): id is string => id != null);

    const roles = roleIds.length
      ? await prismaClient.roles.findMany({
        where: { id: { in: roleIds }, company_id: actor.companyId },
        include: { roles_details: true },
      })
      : [];

    const data = roles.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status ?? null,
      details: row.details ?? '',
      roleDocumentIds: row.roles_details
        .filter((d) => d.ref_table === 'document_library' && d.ref_id != null)
        .map((d) => String(d.ref_id)),
      roleTrainingIds: row.roles_details
        .filter((d) => d.ref_table === 'training_library' && d.ref_id != null)
        .map((d) => String(d.ref_id)),
      roleOtherTags: row.roles_details
        .filter((d) => d.ref_table === 'role_other_tag')
        .map((d) => d.ref_name ?? ''),
    }));

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});


// ─── Employee document collection (admin view) ────────────────────────────────

/**
 * GET /api/resource-center/users/:id/documents
 * Returns all documents required by the employee's role(s), merged with their submission records.
 */
router.get('/users/:id/documents', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId } = await resolveActor(req);
    const userId = BigInt(String(req.params.id));

    // Fetch all roles assigned to this user within this company
    const userRoles = await prismaClient.user_role.findMany({
      where: { user_id: userId },
      include: {
        roles: {
          include: {
            roles_details: true,
          },
        },
      },
    });

    // Collect all document_library IDs required by the user's roles
    const docIdSet = new Set<bigint>();
    const roleDocMap: Record<string, string> = {}; // docId -> role name
    for (const ur of userRoles) {
      if (!ur.roles) continue;
      for (const rd of ur.roles.roles_details) {
        if (rd.ref_table === 'document_library' && rd.ref_id != null) {
          docIdSet.add(rd.ref_id);
          roleDocMap[String(rd.ref_id)] = ur.roles.name ?? 'Unknown role';
        }
      }
    }

    const docIds = Array.from(docIdSet);

    // Fetch the document library entries
    const docs = docIds.length > 0
      ? await prismaClient.document_library.findMany({
        where: { id: { in: docIds } },
      })
      : [];

    // Fetch user's existing submissions for those documents
    const submissions = docIds.length > 0
      ? await prismaClient.user_documents.findMany({
        where: { user_id: userId, document_library_id: { in: docIds } },
        orderBy: { created_at: 'desc' },
      })
      : [];

    const submissionMap = new Map<string, typeof submissions[number]>();
    for (const s of submissions) {
      const key = String(s.document_library_id);
      if (!submissionMap.has(key)) submissionMap.set(key, s);
    }

    // Wallet bridge: documents the worker has shared with this company, keyed by
    // canonical (global) type id. A requirement forked from global type X is
    // "met from wallet" when the worker shared a wallet doc that references X.
    const sharedWalletDocs = await getSharedDocumentsForCompany(companyId, userId);
    const sharedByCanonical = new Map<string, (typeof sharedWalletDocs)[number]>();
    for (const w of sharedWalletDocs) sharedByCanonical.set(w.documentLibraryId, w);

    const data = docs.map((doc) => {
      const sub = submissionMap.get(String(doc.id));
      const canonicalId = String(doc.source_global_document_id ?? doc.id);
      const shared = sharedByCanonical.get(canonicalId) ?? null;
      return {
        documentId: String(doc.id),
        name: doc.name ?? 'Document',
        details: doc.details ?? '',
        requiredByRole: roleDocMap[String(doc.id)] ?? '',
        expiryRequired: doc.expiry_required ?? false,
        required: doc.required ?? true,
        frontside: doc.frontside ?? false,
        backside: doc.backside ?? false,
        status: doc.status ?? null,
        submission: sub
          ? {
            id: String(sub.id),
            status: sub.status ?? 'pending',
            uploadedAt: sub.uploaded_at?.toISOString() ?? null,
            expiryDate: sub.expiry_date?.toISOString() ?? null,
            frontImage: sub.front_image ?? null,
            backImage: sub.back_image ?? null,
            filePath: sub.file_path ?? null,
          }
          : null,
        // Wallet bridge — present when the worker satisfied this requirement
        // by sharing a verified-once wallet document instead of re-uploading.
        satisfiedFromWallet: shared
          ? {
            walletDocumentId: shared.id,
            name: shared.name,
            category: shared.category,
            values: shared.values,
            fileUrl: shared.uploadUrl,
            verificationStatus: shared.verificationStatus,
            grantedAt: shared.grantedAt,
          }
          : null,
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/**
 * PATCH /api/resource-center/users/:id/documents/:docId
 * Admin approves or rejects a document submission.
 * Body: { status: 'approved' | 'rejected', rejectionNote?: string }
 */
router.patch('/users/:id/documents/:docId', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const { companyId: _companyId } = await resolveActor(req); // validate actor
    const userId = BigInt(String(req.params.id));
    const docId = BigInt(String(req.params.docId));
    const { status, rejectionNote } = req.body as { status?: string; rejectionNote?: string };

    if (status !== 'approved' && status !== 'rejected') {
      return res.status(400).json({ success: false, error: 'status must be approved or rejected' });
    }

    // Find the most recent submission for this user + document
    const existing = await prismaClient.user_documents.findFirst({
      where: { user_id: userId, document_library_id: docId },
      orderBy: { created_at: 'desc' },
    });

    if (!existing) {
      return res.status(404).json({ success: false, error: 'No submission found for this document' });
    }

    const updated = await prismaClient.user_documents.update({
      where: { id: existing.id },
      data: {
        status,
        updated_at: new Date(),
        ...(rejectionNote ? { attachment: rejectionNote } : {}),
      },
    });

    return res.status(200).json({
      success: true,
      data: {
        id: String(updated.id),
        status: updated.status,
        updatedAt: updated.updated_at?.toISOString() ?? null,
      },
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

export const resourceCenterController = router;
