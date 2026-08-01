import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { parseCollectionMode, parseJurisdiction } from '../platform/documents.service';
import { resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError, formatDate } from '../../lib/utils';

const router = Router();

type PatchDocumentBody = {
  name?: string;
  details?: string | null;
  status?: 'start' | 'pause' | 'stop';
  expiryRequired?: boolean;
  requiredFlag?: boolean;
  frontside?: boolean;
  backside?: boolean;
  fileFlag?: boolean;
  fileLength?: number;
  templateType?: 'upload' | 'attachment';
  attachment?: string | null;
  collectionMode?: unknown;
  jurisdiction?: unknown;
};

type CreateDocumentBody = {
  sourceType?: 'custom' | 'whitefleet';
  name?: string;
  documentType?: string | null;
  templateType?: 'upload' | 'attachment';
  instructions?: string | null;
  expiryRequired?: boolean;
  frontside?: boolean;
  backside?: boolean;
  fileFlag?: boolean;
  fileLength?: number;
  requiredFlag?: boolean;
  status?: 'start' | 'pause' | 'stop';
  attachment?: string | null;
  collectionMode?: unknown;
  jurisdiction?: unknown;
  template?: {
    id?: string;
    name?: string;
    document_type?: string | null;
    type?: 'upload' | 'attachment';
    expiry_required?: boolean;
    frontside?: boolean;
    backside?: boolean;
    file?: boolean;
    file_length?: number;
    required?: boolean;
    details?: string | null;
    collection_mode?: unknown;
    jurisdiction?: unknown;
  };
};

function documentSubmissionComplete(
  doc: {
    expiry_required?: boolean | null;
    frontside?: boolean | null;
    backside?: boolean | null;
    file?: boolean | null;
  },
  submission: {
    expiry_date?: Date | null;
    front_image?: string | null;
    back_image?: string | null;
    file_path?: string | null;
    images?: string[] | null;
  }
): boolean {
  const hasFile =
    Boolean(submission.file_path) || Boolean(submission.images && submission.images.length > 0);
  if (doc.expiry_required && !submission.expiry_date) return false;
  if (doc.frontside && !submission.front_image) return false;
  if (doc.backside && !submission.back_image) return false;
  if (doc.file && !hasFile) return false;
  return true;
}

function buildUserName(user: { first_name?: string | null; last_name?: string | null; email?: string | null }) {
  const full = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim();
  return full || user.email || 'Unknown user';
}

/** Collapse whitespace; used to match duplicate catalogue rows that share a title but have different ids. */
function normalizeDocumentListName(name: string | null | undefined): string {
  return (name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

router.get('/', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const [documents, companyUsers] = await Promise.all([
      prismaClient.document_library.findMany({
        // Company library = only this company's own docs (custom + forked copies).
        // The global catalogue is surfaced solely through the "Add document" flow
        // (GET /templates), so un-imported globals must NOT appear here.
        where: { company_id: companyId },
        orderBy: { created_at: 'desc' },
        include: {
          user_documents: true,
        },
      }),
      prismaClient.user_details.findMany({
        where: { company_id: companyId },
        include: {
          users: {
            select: { id: true, email: true, first_name: true, last_name: true },
          },
        },
      }),
    ]);

    /** Global ids this company has already forked — hide the catalogue row so only the company copy appears. */
    const forkedGlobalSourceIds = new Set<bigint>();
    /** Normalized names of forked templates (source + copy) — hides duplicate globals that share the same title but different ids. */
    const forkedGlobalTemplateNames = new Set<string>();
    for (const d of documents) {
      if (
        d.company_id === companyId &&
        !d.global &&
        d.source_global_document_id != null
      ) {
        forkedGlobalSourceIds.add(d.source_global_document_id);
        const source = documents.find((x) => x.id === d.source_global_document_id);
        const fromSource = normalizeDocumentListName(source?.name ?? null);
        if (fromSource) forkedGlobalTemplateNames.add(fromSource);
        const fromCopy = normalizeDocumentListName(d.name);
        if (fromCopy) forkedGlobalTemplateNames.add(fromCopy);
      }
    }

    const visibleDocuments = documents.filter((doc) => {
      const isCatalogueGlobal = Boolean(doc.global) && doc.company_id == null;
      if (!isCatalogueGlobal) return true;
      if (forkedGlobalSourceIds.has(doc.id)) return false;
      const catalogueName = normalizeDocumentListName(doc.name);
      if (catalogueName && forkedGlobalTemplateNames.has(catalogueName)) return false;
      return true;
    });

    const items = visibleDocuments.map((doc) => {
      const isGlobal = Boolean(doc.global) && doc.company_id == null;
      const userMap = new Map(companyUsers.map((row) => [String(row.user_id), row]));
      const relatedSubmissions = doc.user_documents.filter((row) => row.user_id != null);
      const submittedCount = relatedSubmissions.filter((row) =>
        documentSubmissionComplete(doc, row)
      ).length;
      const incompleteCount = relatedSubmissions.filter(
        (row) => !documentSubmissionComplete(doc, row)
      ).length;
      const touchedUserIds = new Set(relatedSubmissions.map((row) => String(row.user_id)));
      const notSubmittedCount = companyUsers.filter((row) => !touchedUserIds.has(String(row.user_id)))
        .length;

      const submissionSummary = isGlobal
        ? { submitted: 0, incomplete: 0, notSubmitted: 0, totalUsers: 0 }
        : {
            submitted: submittedCount,
            incomplete: incompleteCount,
            notSubmitted: notSubmittedCount,
            totalUsers: userMap.size,
          };

      return {
        id: String(doc.id),
        name: doc.name ?? '',
        documentType: null,
        templateType: doc.type ?? null,
        status: doc.status ?? null,
        owner: isGlobal ? 'WhiteFleet' : 'Company',
        createdAt: formatDate(doc.created_at),
        updatedAt: formatDate(doc.updated_at ?? doc.created_at),
        expiryRequired: Boolean(doc.expiry_required),
        required: Boolean(doc.required),
        frontside: Boolean(doc.frontside),
        backside: Boolean(doc.backside),
        file: Boolean(doc.file),
        fileLength: doc.file_length != null ? Number(doc.file_length) : 0,
        details: doc.details ?? '',
        attachment: doc.attachment ?? null,
        isGlobal,
        sourceGlobalDocumentId: doc.source_global_document_id != null ? String(doc.source_global_document_id) : null,
        isForkOfGlobalTemplate: !isGlobal && doc.source_global_document_id != null,
        documentVersion: doc.document_version ?? 1,
        collectionMode: parseCollectionMode(doc.collection_mode),
        jurisdiction: parseJurisdiction(doc.jurisdiction),
        submissionSummary,
      };
    });

    return res.status(200).json({ success: true, data: items });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.get('/templates', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const qRaw = req.query.q;
    const q = typeof qRaw === 'string' ? qRaw.trim() : '';
    const limitRaw = Number(req.query.limit);
    const offsetRaw = Number(req.query.offset);
    const limit = Math.min(100, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 20));
    const offset = Math.max(0, Number.isFinite(offsetRaw) ? offsetRaw : 0);

    const statusFilter = {
      OR: [{ status: 'start' as const }, { status: 'active' as const }],
    };

    // Hide globals this company has already imported (forked) so the catalogue
    // only shows what's still available to add.
    const { companyId } = await resolveCompanyActor(req);
    const companyForks = await prismaClient.document_library.findMany({
      where: { company_id: companyId, source_global_document_id: { not: null } },
      select: { source_global_document_id: true },
    });
    const forkedGlobalIds = companyForks
      .map((d) => d.source_global_document_id)
      .filter((id): id is bigint => id != null);
    const notForked = forkedGlobalIds.length > 0 ? [{ id: { notIn: forkedGlobalIds } }] : [];

    const where =
      q.length > 0
        ? {
            AND: [
              { global: true },
              statusFilter,
              ...notForked,
              {
                OR: [
                  { name: { contains: q, mode: 'insensitive' as const } },
                  { details: { contains: q, mode: 'insensitive' as const } },
                ],
              },
            ],
          }
        : {
            AND: [{ global: true }, statusFilter, ...notForked],
          };

    const [templates, total] = await Promise.all([
      prismaClient.document_library.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: limit,
        skip: offset,
      }),
      prismaClient.document_library.count({ where }),
    ]);

    const data = templates.map((row) => ({
      id: String(row.id),
      name: row.name ?? '',
      type: row.type ?? 'upload',
      expiry_required: Boolean(row.expiry_required),
      frontside: Boolean(row.frontside),
      backside: Boolean(row.backside),
      file: Boolean(row.file),
      file_length: row.file_length != null ? Number(row.file_length) : 0,
      required: Boolean(row.required),
      details: row.details ?? '',
      attachment: row.attachment ?? null,
      status: row.status ?? null,
      collection_mode: parseCollectionMode(row.collection_mode),
      jurisdiction: parseJurisdiction(row.jurisdiction),
    }));

    return res.status(200).json({
      success: true,
      data,
      total,
      limit,
      offset,
    });
  } catch (error) {
    const msg = stringifyError(error);
    return res.status(400).json({ success: false, error: msg });
  }
});

// ─── Canonical-match guard (anti-fragmentation) ───────────────────────────────
// Keeps companies on the global catalogue: a custom "Driver Licence" can't be
// satisfied from a worker's Wallet, so we intercept near-duplicate names.

function normalizeDocName(s: string): string {
  return String(s)
    .toLowerCase()
    .replace(/licen[cs]e/g, 'licence') // license/licence → one spelling
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function findCanonicalMatches(name: string): Promise<{ id: string; name: string }[]> {
  const target = normalizeDocName(name);
  if (!target) return [];
  const globals = await prismaClient.document_library.findMany({
    where: { global: true, company_id: null },
    select: { id: true, name: true },
  });
  return globals
    .filter((g) => {
      const gn = normalizeDocName(g.name ?? '');
      return gn.length > 0 && (gn === target || gn.includes(target) || target.includes(gn));
    })
    .map((g) => ({ id: String(g.id), name: g.name ?? '' }));
}

/** Live check the client calls as the user types a custom document name. */
router.get('/canonical-match', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    const data = await findCanonicalMatches(name);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

router.get('/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const documentId = BigInt(String(req.params.id));

    const [doc, companyUsers] = await Promise.all([
      prismaClient.document_library.findFirst({
        where: {
          AND: [
            { id: documentId },
            {
              OR: [
                { company_id: companyId },
                {
                  global: true,
                  company_id: null,
                  OR: [{ status: 'start' }, { status: 'active' }],
                },
              ],
            },
          ],
        },
        include: { user_documents: true },
      }),
      prismaClient.user_details.findMany({
        where: { company_id: companyId },
        include: {
          users: {
            select: { id: true, email: true, first_name: true, last_name: true },
          },
        },
      }),
    ]);

    if (!doc) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }

    const isGlobal = Boolean(doc.global) && doc.company_id == null;

    const companyUsersById = new Map(companyUsers.map((row) => [String(row.user_id), row]));
    const submitted: Array<Record<string, unknown>> = [];
    const incomplete: Array<Record<string, unknown>> = [];
    const touchedUserIds = new Set<string>();

    if (!isGlobal) {
      for (const row of doc.user_documents) {
        if (row.user_id == null) continue;
        const detail = companyUsersById.get(String(row.user_id));
        if (!detail?.users) continue;
        touchedUserIds.add(String(row.user_id));
        const item = {
          id: String(row.id),
          userId: String(row.user_id),
          name: buildUserName(detail.users),
          role: detail.job_type || detail.systemrole || 'User',
          submittedAt: formatDate(row.uploaded_at ?? row.updated_at ?? row.created_at),
          expiryDate: formatDate(row.expiry_date),
          frontImage: row.front_image ?? null,
          backImage: row.back_image ?? null,
          filePath: row.file_path ?? null,
          images: row.images ?? [],
          status: row.status ?? null,
        };
        if (documentSubmissionComplete(doc, row)) submitted.push(item);
        else incomplete.push(item);
      }
    }

    const notSubmitted = isGlobal
      ? []
      : companyUsers
          .filter((row) => !touchedUserIds.has(String(row.user_id)) && row.users)
          .map((row) => ({
            userId: String(row.user_id),
            name: buildUserName(row.users!),
            role: row.job_type || row.systemrole || 'User',
          }));

    return res.status(200).json({
      success: true,
      data: {
        id: String(doc.id),
        name: doc.name ?? '',
        documentType: null,
        templateType: doc.type ?? null,
        status: doc.status ?? null,
        details: doc.details ?? '',
        expiryRequired: Boolean(doc.expiry_required),
        required: Boolean(doc.required),
        frontside: Boolean(doc.frontside),
        backside: Boolean(doc.backside),
        file: Boolean(doc.file),
        fileLength: doc.file_length != null ? Number(doc.file_length) : 0,
        attachment: doc.attachment ?? null,
        createdAt: formatDate(doc.created_at),
        updatedAt: formatDate(doc.updated_at ?? doc.created_at),
        isGlobal,
        sourceGlobalDocumentId: doc.source_global_document_id != null ? String(doc.source_global_document_id) : null,
        isForkOfGlobalTemplate: !isGlobal && doc.source_global_document_id != null,
        documentVersion: doc.document_version ?? 1,
        collectionMode: parseCollectionMode(doc.collection_mode),
        jurisdiction: parseJurisdiction(doc.jurisdiction),
        summary: isGlobal
          ? { submitted: 0, incomplete: 0, notSubmitted: 0, totalUsers: 0 }
          : {
              submitted: submitted.length,
              incomplete: incomplete.length,
              notSubmitted: notSubmitted.length,
              totalUsers: companyUsers.length,
            },
        submitted: isGlobal ? [] : submitted,
        incomplete: isGlobal ? [] : incomplete,
        notSubmitted,
      },
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.patch('/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const documentId = BigInt(String(req.params.id));
    const body = req.body as PatchDocumentBody;

    const existing = await prismaClient.document_library.findFirst({
      where: { id: documentId, company_id: companyId },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }
    if (existing.global) {
      return res.status(403).json({
        success: false,
        error: 'Cannot edit WhiteFleet template; copy it to your library first.',
      });
    }

    const nextName = body.name !== undefined ? String(body.name).trim() : undefined;
    if (nextName !== undefined && !nextName) {
      return res.status(400).json({ success: false, error: 'Document name cannot be empty' });
    }

    await prismaClient.document_library.update({
      where: { id: documentId },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(body.details !== undefined ? { details: body.details } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
        ...(body.expiryRequired !== undefined ? { expiry_required: body.expiryRequired } : {}),
        ...(body.requiredFlag !== undefined ? { required: body.requiredFlag } : {}),
        ...(body.frontside !== undefined ? { frontside: body.frontside } : {}),
        ...(body.backside !== undefined ? { backside: body.backside } : {}),
        ...(body.fileFlag !== undefined ? { file: body.fileFlag } : {}),
        ...(body.fileLength !== undefined ? { file_length: Number(body.fileLength) } : {}),
        ...(body.templateType !== undefined ? { type: body.templateType } : {}),
        ...(body.attachment !== undefined ? { attachment: body.attachment } : {}),
        ...(body.collectionMode !== undefined
          ? { collection_mode: parseCollectionMode(body.collectionMode) }
          : {}),
        ...(body.jurisdiction !== undefined ? { jurisdiction: parseJurisdiction(body.jurisdiction) } : {}),
        document_version: { increment: 1 },
        updated_at: new Date(),
      },
    });

    return res.status(200).json({
      success: true,
      data: { id: String(documentId), name: nextName ?? existing.name ?? '' },
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

/** Remove a company-owned document (e.g. unfork WhiteFleet copy). Blocked if submissions or roles reference it. */
router.delete('/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const documentId = BigInt(String(req.params.id));

    const existing = await prismaClient.document_library.findFirst({
      where: { id: documentId, company_id: companyId },
    });
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Document not found' });
    }
    if (existing.global) {
      return res.status(403).json({
        success: false,
        error: 'Cannot delete WhiteFleet templates from the client; remove company copies only.',
      });
    }

    const [submissionCount, roleRefCount] = await Promise.all([
      prismaClient.user_documents.count({ where: { document_library_id: documentId } }),
      prismaClient.roles_details.count({
        where: { ref_table: 'document_library', ref_id: documentId },
      }),
    ]);

    if (submissionCount > 0) {
      return res.status(409).json({
        success: false,
        error: `Cannot remove: ${submissionCount} user submission(s) reference this document.`,
      });
    }
    if (roleRefCount > 0) {
      return res.status(409).json({
        success: false,
        error: `Cannot remove: ${roleRefCount} role requirement(s) still reference this document. Remove it from roles first.`,
      });
    }

    await prismaClient.document_library.delete({ where: { id: documentId } });

    return res.status(200).json({ success: true, data: { id: String(documentId) } });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

router.post('/', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const uid = req.supabaseAuth?.supabaseUserId;
    if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

    const { companyId } = await resolveCompanyActor(req);
    const body = req.body as CreateDocumentBody;

    let payload: {
      name: string;
      type: 'upload' | 'attachment';
      details: string | null;
      expiry_required: boolean;
      frontside: boolean;
      backside: boolean;
      file: boolean;
      file_length: number;
      required: boolean;
      attachment: string | null;
      status: 'start' | 'pause' | 'stop';
      collection_mode: ReturnType<typeof parseCollectionMode>;
      jurisdiction: ReturnType<typeof parseJurisdiction>;
    };

    if (body.sourceType === 'whitefleet' && body.template) {
      payload = {
        name: String(body.template.name ?? '').trim(),
        type: body.template.type ?? 'upload',
        details: body.template.details ?? null,
        expiry_required: Boolean(body.template.expiry_required),
        frontside: Boolean(body.template.frontside),
        backside: Boolean(body.template.backside),
        file: Boolean(body.template.file),
        file_length: Number(body.template.file_length ?? 0),
        required: Boolean(body.template.required),
        attachment: null,
        status: 'start',
        collection_mode: parseCollectionMode(body.template.collection_mode),
        jurisdiction: parseJurisdiction(body.template.jurisdiction),
      };
    } else {
      payload = {
        name: String(body.name ?? '').trim(),
        type: body.templateType ?? 'upload',
        details: body.instructions ?? null,
        expiry_required: Boolean(body.expiryRequired),
        frontside: Boolean(body.frontside),
        backside: Boolean(body.backside),
        file: Boolean(body.fileFlag),
        file_length: body.fileFlag ? Number(body.fileLength ?? 0) : 0,
        required: Boolean(body.requiredFlag),
        attachment: body.templateType === 'attachment' ? body.attachment ?? null : null,
        status: body.status ?? 'start',
        collection_mode: parseCollectionMode(body.collectionMode),
        jurisdiction: parseJurisdiction(body.jurisdiction),
      };
    }

    if (!payload.name) {
      return res.status(400).json({ success: false, error: 'Document name is required' });
    }

    // Anti-fragmentation: block a custom doc that duplicates a canonical type,
    // unless the admin explicitly overrides. Imports from the WhiteFleet library
    // are canonical already and skip the check.
    const isWhitefleetImport = body.sourceType === 'whitefleet' && !!body.template;
    const allowCustom = (req.body as { allowCustom?: boolean }).allowCustom === true;
    if (!isWhitefleetImport && !allowCustom) {
      const matches = await findCanonicalMatches(payload.name);
      if (matches.length > 0) {
        return res.status(409).json({
          success: false,
          code: 'CANONICAL_MATCH',
          error: `WhiteFleet already has "${matches[0].name}". Import it instead of creating a custom copy.`,
          data: { matches },
        });
      }
    }

    const created = await prismaClient.document_library.create({
      data: {
        company_id: companyId,
        name: payload.name,
        type: payload.type,
        details: payload.details,
        expiry_required: payload.expiry_required,
        frontside: payload.frontside,
        backside: payload.backside,
        file: payload.file,
        file_length: payload.file_length,
        required: payload.required,
        attachment: payload.attachment,
        status: payload.status,
        global: false,
        collection_mode: payload.collection_mode,
        jurisdiction: payload.jurisdiction,
        updated_at: new Date(),
      },
    });

    return res.status(201).json({
      success: true,
      data: {
        id: String(created.id),
        name: created.name ?? '',
      },
    });
  } catch (error) {
    const msg = stringifyError(error);
    const status = msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

export const documentsController = router;
