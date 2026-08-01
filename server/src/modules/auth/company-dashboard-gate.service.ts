import type { companies } from '@prisma/client';
import { prismaClient } from '../../prisma/client';

type CompanyGateRow = Pick<
  companies,
  | 'name'
  | 'logo'
  | 'registration_approval_status'
  | 'billing_status'
  | 'subscription_current_period_end'
  | 'subscription_grace_until'
>;

// ─── In-memory gate cache ─────────────────────────────────────────────────────
// Keyed by supabaseUserId. Avoids hitting the DB on every page navigation.

const gateCache = new Map<string, { result: Record<string, unknown>; expiresAt: number }>();
const GATE_CACHE_TTL_MS = 30 * 1000; // 30 seconds — short enough to reflect approval changes

/** Invalidate the gate cache for a specific user (call after registration, profile changes, etc.) */
export function invalidateGateCache(supabaseUserId: string) {
  gateCache.delete(supabaseUserId);
}

function getCachedGate(supabaseUserId: string): Record<string, unknown> | null {
  const entry = gateCache.get(supabaseUserId);
  if (entry && entry.expiresAt > Date.now()) return entry.result;
  gateCache.delete(supabaseUserId);
  return null;
}

function setCachedGate(supabaseUserId: string, result: Record<string, unknown>) {
  // Don't cache needsRegistration or errors — those should always be re-evaluated
  if (result.needsRegistration || result.invalidRole) return;
  gateCache.set(supabaseUserId, { result, expiresAt: Date.now() + GATE_CACHE_TTL_MS });
}

// ─── Business logic ───────────────────────────────────────────────────────────

/** Mirrors whitefleet-dashboard `companyDashboardAccess` (company login / tenant gate). */
function companyDashboardAccess(company: CompanyGateRow | null): { ok: boolean; phase: string } {
  if (!company) return { ok: false, phase: 'no_company' };
  const reg = String(company.registration_approval_status ?? '').toLowerCase();
  const bill = String(company.billing_status ?? '').toLowerCase();

  if (reg === 'rejected') return { ok: false, phase: 'rejected' };
  if (reg === 'pending_review') return { ok: false, phase: 'pending_registration' };
  if (reg !== 'approved') return { ok: false, phase: 'unknown_registration' };

  if (bill === 'canceled') return { ok: false, phase: 'canceled' };
  if (bill === 'suspended') return { ok: false, phase: 'suspended' };
  if (bill === 'unpaid') return { ok: true, phase: 'approved_awaiting_payment' };

  if (bill === 'active') {
    const now = Date.now();
    const graceRaw = company.subscription_grace_until;
    const grace = graceRaw ? new Date(graceRaw).getTime() : 0;
    if (grace && !Number.isNaN(grace) && grace > now) return { ok: true, phase: 'grace' };

    const endRaw = company.subscription_current_period_end;
    const end = endRaw ? new Date(endRaw).getTime() : null;
    if (end == null || Number.isNaN(end)) return { ok: true, phase: 'legacy_active' };
    if (end > now) return { ok: true, phase: 'active' };
    return { ok: false, phase: 'expired' };
  }

  return { ok: false, phase: 'unknown_billing' };
}

function displayName(user: {
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
}): string {
  const mid = user.middle_name ? `${user.middle_name} ` : '';
  return `${user.first_name ?? ''} ${mid}${user.last_name ?? ''}`.trim();
}

// ─── Employee sub-resolver ────────────────────────────────────────────────────

async function resolveEmployeeDashboardGate(
  user: {
    id: bigint;
    email: string | null;
    first_name: string | null;
    middle_name: string | null;
    last_name: string | null;
  },
  selectedCompanyId: string | undefined,
): Promise<Record<string, unknown>> {
  const memberships = await prismaClient.user_company_memberships.findMany({
    where: { user_id: user.id, status: 'active' },
    include: {
      companies: {
        select: {
          name: true,
          logo: true,
          registration_approval_status: true,
          billing_status: true,
          subscription_current_period_end: true,
          subscription_grace_until: true,
        },
      },
    },
  });

  if (memberships.length === 0) {
    return {
      isEmployee: true,
      employeeNoCompanies: true,
      needsRegistration: false,
      needsBootstrap: false,
      needsApproval: true,
      accessPhase: 'no_employee_membership',
      id: Number(user.id),
      email: user.email,
      name: displayName(user),
      systemrole: 'employee',
      company_name: null,
      company_logo: null,
      reason: 'No active company memberships. Accept an invitation in the app or ask your employer to invite you by email.',
    };
  }

  let pick = memberships[0];
  if (selectedCompanyId) {
    const found = memberships.find((m) => m.company_id === selectedCompanyId);
    if (found) pick = found;
  }

  const companyData = pick.companies;
  if (!companyData) {
    return {
      isEmployee: true,
      employeeNoCompanies: true,
      needsApproval: true,
      accessPhase: 'company_data_unavailable',
      id: Number(user.id),
      email: user.email,
      name: displayName(user),
    };
  }

  const access = companyDashboardAccess(companyData);

  const ud = await prismaClient.user_details.findFirst({
    where: { user_id: user.id, company_id: pick.company_id },
    orderBy: { id: 'desc' },
    select: { profile_photo: true },
  });

  return {
    isEmployee: true,
    needsRegistration: false,
    needsBootstrap: false,
    needsApproval: !access.ok,
    accessPhase: access.phase,
    id: Number(user.id),
    email: user.email,
    name: displayName(user),
    systemrole: 'employee',
    isMainAdmin: false,
    company_id: pick.company_id,
    company_name: companyData.name,
    company_logo: companyData.logo ?? null,
    company_access_phase: access.phase,
    profile_photo: ud?.profile_photo ?? null,
    membershipCount: memberships.length,
  };
}

// ─── Main resolver ────────────────────────────────────────────────────────────

/**
 * Resolves company-dashboard access using Prisma (same rules as dashboard `companyDashboardGate`).
 * Results are cached in-process for 30 seconds per user to eliminate redundant DB roundtrips.
 *
 * @param selectedCompanyId Optional company UUID for employees with multiple memberships (mobile).
 */
export async function resolveCompanyDashboardGate(
  supabaseUserId: string,
  emailFromJwt: string,
  selectedCompanyId?: string | null,
): Promise<Record<string, unknown>> {
  // ── Cache check ──────────────────────────────────────────────────────────────
  const cacheKey = selectedCompanyId ? `${supabaseUserId}:${selectedCompanyId}` : supabaseUserId;
  const cached = getCachedGate(cacheKey);
  if (cached) return cached;

  const result = await _resolveGate(supabaseUserId, emailFromJwt, selectedCompanyId);
  setCachedGate(cacheKey, result);
  return result;
}

async function _resolveGate(
  supabaseUserId: string,
  emailFromJwt: string,
  selectedCompanyId?: string | null,
): Promise<Record<string, unknown>> {
  const emailNorm = (emailFromJwt || '').trim().toLowerCase();

  // ── Step 1: Find user — try both supabase_auth_id and email IN PARALLEL ──────
  const [userBySb, userByEmail] = await Promise.all([
    prismaClient.users.findFirst({
      where: { supabase_auth_id: supabaseUserId },
      select: { id: true, email: true, first_name: true, middle_name: true, last_name: true },
    }),
    emailNorm
      ? prismaClient.users.findFirst({
          where: { email: { equals: emailNorm, mode: 'insensitive' } },
          select: { id: true, email: true, first_name: true, middle_name: true, last_name: true },
        })
      : Promise.resolve(null),
  ]);

  const user = userBySb ?? userByEmail ?? null;

  if (!user) {
    // Check registration lead — needed to show appropriate error
    const lead = emailNorm
      ? await prismaClient.invitations.findFirst({
          where: { email: { equals: emailNorm, mode: 'insensitive' }, status: 'registration_lead' },
          orderBy: { id: 'desc' },
          select: { phone: true },
        })
      : null;
    return lead?.phone
      ? { needsRegistration: true, needsBootstrap: false, reason: 'Continue company registration.' }
      : { needsRegistration: true, needsBootstrap: false, reason: 'No company profile is linked to this sign-in. Complete registration or contact support.' };
  }

  // ── Step 2: Fetch Platform Staff ──────────────────────────────────────────────
  const platformStaff = await prismaClient.platform_staff.findUnique({
    where: { user_id: user.id },
    select: { role: true },
  });

  if (platformStaff) {
    const ud = await prismaClient.user_details.findFirst({
      where: { user_id: user.id },
      orderBy: { id: 'desc' },
      select: { profile_photo: true },
    });
    return {
      isPlatformStaff: true,
      platformRole: platformStaff.role,
      needsRegistration: false,
      needsBootstrap: false,
      needsApproval: false,
      invalidRole: false,
      id: Number(user.id),
      email: user.email,
      name: displayName(user),
      systemrole: 'platform',
      isMainAdmin: false,
      company_id: '',
      company_name: 'WhiteFleet Platform',
      company_logo: null,
      profile_photo: ud?.profile_photo ?? null,
    };
  }

  // ── Step 3: Fetch all administrative memberships (admin/manager) ─────────────
  const [adminDetails, companyAdminLinks, memberships] = await Promise.all([
    prismaClient.user_details.findMany({
      where: { 
        user_id: user.id, 
        systemrole: { in: ['admin', 'supervisor', 'accountant'] },
        company_id: { not: null }
      },
      include: { companies: { select: { id: true, name: true, logo: true } } }
    }),
    prismaClient.company_admin.findMany({
      where: { user_id: user.id, NOT: { is_deleted: true } },
      include: { companies: { select: { id: true, name: true, logo: true } } }
    }),
    prismaClient.user_company_memberships.findMany({
      where: { user_id: user.id },
      orderBy: { id: 'desc' }
    })
  ]);

  // Combine and deduplicate
  const companyMap = new Map<string, { id: string, name: string, logo: string | null, role: string, isMainAdmin: boolean, isReleased: boolean }>();

  const isMembershipDisabled = (cid: string) => {
    const active = memberships.find(x => x.company_id === cid && x.status === 'active');
    if (active) return false;
    // If there is no active membership, treat it as disabled (released or invited)
    return true;
  };

  for (const link of companyAdminLinks) {
    if (!link.companies || !link.company_id) continue;
    companyMap.set(link.company_id, {
      id: link.company_id,
      name: link.companies.name,
      logo: link.companies.logo,
      role: 'admin',
      isMainAdmin: true,
      isReleased: isMembershipDisabled(link.company_id)
    });
  }

  for (const detail of adminDetails) {
    if (!detail.companies || !detail.company_id) continue;
    // Don't downgrade an admin to a supervisor or accountant if they are already in companyMap as admin
    if (companyMap.has(detail.company_id) && companyMap.get(detail.company_id)!.role === 'admin') continue;
    
    companyMap.set(detail.company_id, {
      id: detail.company_id,
      name: detail.companies.name,
      logo: detail.companies.logo,
      role: detail.systemrole ?? 'admin',
      isMainAdmin: false,
      isReleased: isMembershipDisabled(detail.company_id)
    });
  }

  const allCompanies = Array.from(companyMap.values());
  const membershipCount = allCompanies.length;

  // ── Step 4: Handle no admin/supervisor/accountant access ───────────────────────────────────
  const activeCompanies = allCompanies.filter(c => !c.isReleased);

  if (activeCompanies.length === 0 && allCompanies.length > 0) {
    // Released from all administrative companies
    return {
      needsRegistration: false,
      needsBootstrap: false,
      needsApproval: true,
      accessPhase: 'released_from_all',
      id: Number(user.id),
      email: user.email,
      name: displayName(user),
      systemrole: 'employee',
      isMainAdmin: false,
      company_id: '',
      company_name: '',
      company_logo: null,
      allCompanies,
      membershipCount
    };
  }

  if (membershipCount === 0) {
    // Check if they are a regular worker (user/supervisor/accountant)
    const hasWorkerRole = await prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: { not: null } }
    });

    if (hasWorkerRole) {
      // They belong to a company but lack admin/supervisor/accountant role
      return {
        needsRegistration: false,
        needsBootstrap: false,
        needsApproval: true,
        accessPhase: 'wrong_app_use_mobile',
        id: Number(user.id),
        email: user.email,
        name: displayName(user),
        systemrole: hasWorkerRole.systemrole ?? 'employee',
        company_id: hasWorkerRole.company_id,
        isMainAdmin: false,
        company_name: '',
        company_logo: null,
      };
    }

    // Check registration lead if completely new
    const lookupEmail = emailNorm || user.email || '';
    const lead = lookupEmail
      ? await prismaClient.invitations.findFirst({
          where: { email: { equals: lookupEmail, mode: 'insensitive' }, status: 'registration_lead' },
          orderBy: { id: 'desc' },
          select: { phone: true },
        })
      : null;

    if (lead?.phone) {
      return { needsRegistration: true, needsBootstrap: false, reason: 'Complete company registration to continue.' };
    }

    return {
      needsRegistration: true,
      needsBootstrap: false,
      reason: 'No company profile is linked to this account. Complete registration or contact support.',
    };
  }

  // ── Step 5: Pick the selected company or fallback to first active ────────────
  let selectedData = activeCompanies[0];
  if (selectedCompanyId) {
    const found = activeCompanies.find(c => c.id === selectedCompanyId);
    if (found) selectedData = found;
  }

  const companyId = selectedData.id;
  const role = selectedData.role;
  const isMainAdmin = selectedData.isMainAdmin;

  // ── Step 6: Fetch company data and profile photo ─────────────────────────────
  const [companyData, ud] = await Promise.all([
    prismaClient.companies.findUnique({
      where: { id: companyId },
      select: {
        name: true,
        logo: true,
        registration_approval_status: true,
        billing_status: true,
        subscription_current_period_end: true,
        subscription_grace_until: true,
      },
    }),
    prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: companyId },
      orderBy: { id: 'desc' },
      select: { profile_photo: true },
    })
  ]);

  if (!companyData) {
    return {
      needsRegistration: false,
      needsBootstrap: false,
      needsApproval: true,
      accessPhase: 'company_data_unavailable',
      id: Number(user.id),
      email: user.email,
      name: displayName(user),
      systemrole: role,
      isMainAdmin,
      company_id: companyId,
      company_name: '',
      company_logo: null,
      company_access_phase: 'company_data_unavailable',
      profile_photo: ud?.profile_photo ?? null,
      allCompanies,
      membershipCount
    };
  }

  const access = companyDashboardAccess(companyData);

  return {
    needsRegistration: false,
    needsBootstrap: false,
    needsApproval: !access.ok,
    accessPhase: access.phase,
    id: Number(user.id),
    email: user.email,
    name: displayName(user),
    systemrole: role,
    isMainAdmin,
    company_id: companyId,
    company_name: companyData.name,
    company_logo: companyData.logo ?? null,
    company_access_phase: access.phase,
    profile_photo: ud?.profile_photo ?? null,
    allCompanies,
    membershipCount
  };
}
