import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { supabaseAdmin } from '../../supabase/admin';
import { writePlatformAudit } from './platform.audit';

function mapWorkerPoolProfileRow(p: {
  id: bigint;
  user_id: bigint;
  visible_to_employers: boolean;
  headline: string | null;
  skills: string[];
  availability_note: string | null;
  updated_at: Date;
  users: {
    id: bigint;
    email: string | null;
    first_name: string | null;
    last_name: string | null;
    created_at: Date | null;
  } | null;
}) {
  return {
    id: p.id.toString(),
    user_id: p.user_id.toString(),
    visible_to_employers: p.visible_to_employers,
    headline: p.headline,
    skills: p.skills,
    availability_note: p.availability_note,
    updated_at: p.updated_at,
    user: p.users
      ? {
          id: p.users.id.toString(),
          email: p.users.email,
          first_name: p.users.first_name,
          last_name: p.users.last_name,
          created_at: p.users.created_at,
        }
      : null,
  };
}

export async function listWorkerPoolForPlatform(input: { take: number; skip: number }) {
  const staffRows = await prismaClient.platform_staff.findMany({ select: { user_id: true } });
  const staffUserIds = staffRows.map((r) => r.user_id);

  const where = {
    visible_to_employers: true,
    ...(staffUserIds.length > 0 ? { user_id: { notIn: staffUserIds } } : {}),
  };

  const [profiles, total] = await Promise.all([
    prismaClient.worker_platform_profiles.findMany({
      where,
      orderBy: { updated_at: 'desc' },
      take: input.take,
      skip: input.skip,
      include: {
        users: {
          select: {
            id: true,
            email: true,
            first_name: true,
            last_name: true,
            created_at: true,
          },
        },
      },
    }),
    prismaClient.worker_platform_profiles.count({ where }),
  ]);

  const items = profiles.map((p) => mapWorkerPoolProfileRow(p));

  return { items, total };
}

/**
 * Company employers: search opt-in worker pool (same visibility rules as platform list).
 * Optional `q` matches name, email, headline, availability note, or an exact skills[] tag.
 * Excludes platform staff and users already active in `excludeCompanyId`.
 */
export async function listWorkerPoolForEmployer(input: {
  take: number;
  skip: number;
  q?: string | null;
  excludeCompanyId?: string | null;
}) {
  const staffRows = await prismaClient.platform_staff.findMany({ select: { user_id: true } });
  const staffUserIds = staffRows.map((r) => r.user_id);

  let companyMemberIds: bigint[] = [];
  if (input.excludeCompanyId) {
    const members = await prismaClient.user_company_memberships.findMany({
      where: { company_id: input.excludeCompanyId, status: 'active' },
      select: { user_id: true },
    });
    companyMemberIds = members.map((m) => m.user_id);
  }

  const excludeIds = [...new Set([...staffUserIds, ...companyMemberIds])];

  const q = input.q?.trim();
  const textOr: Prisma.worker_platform_profilesWhereInput[] = [];
  if (q) {
    textOr.push(
      { headline: { contains: q, mode: 'insensitive' } },
      { availability_note: { contains: q, mode: 'insensitive' } },
      { skills: { hasSome: [q] } },
      {
        users: {
          OR: [
            { first_name: { contains: q, mode: 'insensitive' } },
            { last_name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        },
      },
    );
  }

  const where: Prisma.worker_platform_profilesWhereInput = {
    visible_to_employers: true,
    ...(excludeIds.length > 0 ? { user_id: { notIn: excludeIds } } : {}),
    ...(textOr.length > 0 ? { OR: textOr } : {}),
  };

  const [profiles, total] = await Promise.all([
    prismaClient.worker_platform_profiles.findMany({
      where,
      orderBy: { updated_at: 'desc' },
      take: input.take,
      skip: input.skip,
      include: {
        users: {
          select: {
            id: true,
            email: true,
            first_name: true,
            last_name: true,
            created_at: true,
          },
        },
      },
    }),
    prismaClient.worker_platform_profiles.count({ where }),
  ]);

  const items = profiles.map((p) => mapWorkerPoolProfileRow(p));

  return { items, total };
}

export async function setWorkerVisibilityForPlatform(
  userId: bigint,
  visible: boolean,
  actorUserId: bigint,
) {
  const user = await prismaClient.users.findUnique({
    where: { id: userId },
    select: { id: true, platform_staff: { select: { id: true } } },
  });
  if (!user) {
    throw new Error('User not found');
  }
  if (user.platform_staff) {
    throw new Error('Platform staff accounts are not part of the worker pool');
  }

  const profile = await prismaClient.worker_platform_profiles.upsert({
    where: { user_id: userId },
    create: {
      user_id: userId,
      visible_to_employers: visible,
    },
    update: {
      visible_to_employers: visible,
      updated_at: new Date(),
    },
    include: {
      users: {
        select: { id: true, email: true, first_name: true, last_name: true },
      },
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'worker.platform_visibility.set',
    resourceType: 'user',
    resourceId: String(userId),
    metadata: { visible_to_employers: visible },
  });

  return {
    id: profile.id.toString(),
    user_id: profile.user_id.toString(),
    visible_to_employers: profile.visible_to_employers,
    headline: profile.headline,
    skills: profile.skills,
    availability_note: profile.availability_note,
    updated_at: profile.updated_at,
    user: profile.users
      ? {
          id: profile.users.id.toString(),
          email: profile.users.email,
          first_name: profile.users.first_name,
          last_name: profile.users.last_name,
        }
      : null,
  };
}

export async function createPlatformWorker(input: {
  email: string;
  firstName: string;
  lastName: string;
  actorUserId: bigint;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  
  const existingUser = await prismaClient.users.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } }
  });
  if (existingUser) {
    throw new Error('User email is already registered');
  }

  const pwd = randomBytes(12).toString('hex');
  const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email: normalizedEmail,
    password: pwd,
    email_confirm: true,
    user_metadata: {
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
    },
  });

  if (createErr || !createdAuth.user) {
    throw new Error(createErr?.message || 'Failed to create Supabase auth user');
  }

  const supabaseUserId = createdAuth.user.id;

  const result = await prismaClient.$transaction(async (tx) => {
    const createdUser = await tx.users.create({
      data: {
        supabase_auth_id: supabaseUserId,
        email: normalizedEmail,
        first_name: input.firstName.trim(),
        last_name: input.lastName.trim(),
        company_owner: false,
      },
    });

    const profile = await tx.worker_platform_profiles.create({
      data: {
        user_id: createdUser.id,
        visible_to_employers: true,
        skills: [],
      },
      include: {
        users: { select: { id: true, email: true, first_name: true, last_name: true, created_at: true } }
      }
    });

    return profile;
  });

  await writePlatformAudit({
    actorUserId: input.actorUserId,
    action: 'worker.platform_pool.add',
    resourceType: 'user',
    resourceId: String(result.user_id),
    metadata: { email: normalizedEmail },
  });

  return mapWorkerPoolProfileRow(result);
}
