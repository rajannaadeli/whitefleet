import type { Request } from 'express';
import { prismaClient } from '../prisma/client';

export type CompanyActor = {
  userId: bigint;
  companyId: string;
  email: string;
};

export type CompanyActorWithRole = CompanyActor & {
  /** Resolved system role for this actor in this company */
  systemrole: 'admin' | 'supervisor' | 'accountant' | 'employee';
  /** Department (group) IDs where this actor has supervisor or admin role */
  supervisedGroupIds: string[];
  /** Whether the actor is a full company admin */
  isAdmin: boolean;
};

/**
 * Resolves the authenticated user's company scope from a Supabase-authed request.
 *
 * Resolution order:
 * 1. If `req.query.companyId` is provided, verifies the user has an active membership
 *    or is a company admin for that specific company.
 * 2. Otherwise, falls back to the most recent company_admin link, then user_details.
 *
 * This is the canonical company-scope resolver — all modules should import from here
 * instead of defining local copies.
 */
export async function resolveCompanyActor(req: Request): Promise<CompanyActor> {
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
      return { userId: user.id, companyId: requested, email };
    }
    throw new Error('Invalid or unauthorized company scope');
  }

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

  const companyId = adminLink?.company_id || detail?.company_id;
  if (!companyId) throw new Error('No company scope found');

  return { userId: user.id, companyId, email };
}

/**
 * Same as `resolveCompanyActor` but additionally verifies the user is a
 * company admin (i.e. has an active row in `company_admin`).
 *
 * Use this on all mutation endpoints (POST/PATCH/DELETE) for company resources.
 */
export async function resolveCompanyAdmin(req: Request): Promise<CompanyActor> {
  const actor = await resolveCompanyActor(req);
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

/**
 * Resolves the actor and allows access for both company admins AND supervisors.
 * Returns enriched context including systemrole and the IDs of departments
 * this actor supervises — used to scope their data access.
 *
 * Use this on invite, assign-department, and read endpoints that supervisors
 * should be able to access (scoped to their departments).
 */
export async function resolveCompanyActorOrSupervisor(req: Request): Promise<CompanyActorWithRole> {
  const actor = await resolveCompanyActor(req);

  const [adminRow, groupMemberships, userDetail] = await Promise.all([
    prismaClient.company_admin.findFirst({
      where: { user_id: actor.userId, company_id: actor.companyId, is_deleted: { not: true } },
      select: { id: true },
    }),
    prismaClient.user_group.findMany({
      where: { user_id: actor.userId, groups: { company_id: actor.companyId } },
      select: { group_id: true, role: true },
    }),
    prismaClient.user_details.findFirst({
      where: { user_id: actor.userId, company_id: actor.companyId },
      orderBy: { created_at: 'desc' },
      select: { systemrole: true },
    }),
  ]);

  const isAdmin = Boolean(adminRow);
  const supervisedGroupIds = groupMemberships
    .filter((g) => ['admin', 'supervisor'].includes(g.role ?? ''))
    .map((g) => g.group_id)
    .filter((id): id is string => id != null);

  const systemrole: CompanyActorWithRole['systemrole'] = isAdmin
    ? 'admin'
    : ((userDetail?.systemrole ?? 'employee') as CompanyActorWithRole['systemrole']);

  // Must be admin OR supervisor to proceed
  if (!isAdmin && systemrole !== 'supervisor') {
    throw new Error('Forbidden: admins and supervisors only');
  }

  return { ...actor, systemrole, supervisedGroupIds, isAdmin };
}

/**
 * Checks if a given user is a company admin.
 */
export async function isCompanyAdmin(userId: bigint, companyId: string): Promise<boolean> {
  const row = await prismaClient.company_admin.findFirst({
    where: { user_id: userId, company_id: companyId, is_deleted: { not: true } },
  });
  return Boolean(row);
}
