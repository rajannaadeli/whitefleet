import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { supabaseAdmin } from '../../supabase/admin';
import { normalizePlatformEmail } from './banned-email.service';
import { writePlatformAudit } from './platform.audit';

// ─── Default Designations ────────────────────────────────────────────────────

const DEFAULT_DESIGNATIONS = [
  { name: 'Admin', details: 'Full access — manages company settings, team, and operations.' },
  { name: 'Supervisor', details: 'Oversees daily operations, tasks, and team scheduling.' },
  { name: 'Accountant', details: 'Manages company finances, payroll, and billing.' },
  { name: 'Employee', details: 'Standard worker with access to assigned tasks and compliance requirements.' },
];

/**
 * Seeds the 3 default designations for a newly approved company.
 * Idempotent — skips if any designation already exists for the company.
 */
export async function createDefaultDesignations(companyId: string) {
  const existing = await prismaClient.roles.count({ where: { company_id: companyId } });
  if (existing > 0) return; // already seeded

  await prismaClient.roles.createMany({
    data: DEFAULT_DESIGNATIONS.map((d) => ({
      company_id: companyId,
      name: d.name,
      details: d.details,
      status: 'start',
      is_system: true,
      updated_at: new Date(),
    })),
    skipDuplicates: true,
  });
}

export type RegistrationApprovalStatus = 'pending_review' | 'approved' | 'rejected';
export type CompanyBillingStatus = 'unpaid' | 'active' | 'suspended' | 'canceled';

const REGISTRATION_APPROVAL_STATUSES: RegistrationApprovalStatus[] = [
  'pending_review',
  'approved',
  'rejected',
];

const BILLING_STATUSES: CompanyBillingStatus[] = ['unpaid', 'active', 'suspended', 'canceled'];

export async function listCompaniesForPlatform(input: {
  registrationApprovalStatus?: RegistrationApprovalStatus;
  billingStatus?: CompanyBillingStatus;
  /** When true and no explicit registration filter, omit companies still awaiting registration approval. */
  excludePendingRegistration?: boolean;
  take: number;
  skip: number;
}) {
  const where: Prisma.companiesWhereInput = {};

  if (input.registrationApprovalStatus) {
    where.registration_approval_status = input.registrationApprovalStatus;
  }
  if (input.billingStatus) {
    where.billing_status = input.billingStatus;
  }
  if (input.excludePendingRegistration && !input.registrationApprovalStatus) {
    where.registration_approval_status = { not: 'pending_review' };
  }

  const [items, total] = await Promise.all([
    prismaClient.companies.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: input.take,
      skip: input.skip,
      select: {
        id: true,
        name: true,
        abn: true,
        suburb: true,
        logo: true,
        created_at: true,
        registration_approval_status: true,
        billing_status: true,
        subscription_current_period_end: true,
        subscription_grace_until: true,
        plan_tier: true,
        stripe_customer_id: true,
        business_type: true,
      },
    }),
    prismaClient.companies.count({ where }),
  ]);

  return { items, total };
}

/** Leads from users who signed in (registration-lead) but have not finished company registration. */
export async function listRegistrationLeadsForPlatform(input: { take: number; skip: number }) {
  const where = { status: 'registration_lead' as const };

  const [items, total] = await Promise.all([
    prismaClient.invitations.findMany({
      where,
      orderBy: [{ sent_at: 'desc' }, { id: 'desc' }],
      take: input.take,
      skip: input.skip,
      select: {
        id: true,
        email: true,
        phone: true,
        sent_at: true,
        created_at: true,
      },
    }),
    prismaClient.invitations.count({ where }),
  ]);

  return {
    items: items.map((row) => ({
      id: row.id.toString(),
      email: row.email,
      phone: row.phone,
      sent_at: row.sent_at,
      created_at: row.created_at,
    })),
    total,
  };
}

export async function getCompanyForPlatform(companyId: string) {
  const company = await prismaClient.companies.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      name: true,
      abn: true,
      suburb: true,
      logo: true,
      created_at: true,
      registration_approval_status: true,
      billing_status: true,
      subscription_current_period_end: true,
      subscription_grace_until: true,
      access_override_note: true,
      plan_tier: true,
      stripe_customer_id: true,
      registration_consents_json: true,
      registration_completed_at: true,
      business_type: true,
      invitations: {
        where: { company_id: companyId },
        orderBy: [{ sent_at: 'desc' }, { id: 'desc' }],
        take: 100,
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          sent_at: true,
          created_at: true,
          invitee_first_name: true,
          invitee_last_name: true,
        },
      },
      user_details: {
        where: { user_id: { not: null } },
        take: 50,
        select: {
          user_id: true,
          systemrole: true,
          status: true,
          phone_number: true,
          address: true,
          city: true,
          state: true,
          postal_code: true,
          country: true,
          profile_completed: true,
          users: {
            select: {
              id: true,
              email: true,
              first_name: true,
              middle_name: true,
              last_name: true,
              supabase_auth_id: true,
            },
          },
        },
      },
    },
  });
  if (!company) return null;

  const { registration_consents_json, invitations, ...rest } = company;

  return {
    ...rest,
    registration_consents: registration_consents_json,
    registration_completed_at: company.registration_completed_at,
    invited_admins: invitations.map((inv) => ({
      id: inv.id.toString(),
      email: inv.email,
      phone: inv.phone,
      status: inv.status,
      sent_at: inv.sent_at,
      created_at: inv.created_at,
      first_name: inv.invitee_first_name,
      last_name: inv.invitee_last_name,
    })),
    user_details: company.user_details.map((row) => ({
      user_id: row.user_id != null ? row.user_id.toString() : null,
      systemrole: row.systemrole,
      status: row.status,
      phone_number: row.phone_number,
      address: row.address,
      city: row.city,
      state: row.state,
      postal_code: row.postal_code,
      country: row.country,
      profile_completed: row.profile_completed,
      users: row.users
        ? {
            id: row.users.id.toString(),
            email: row.users.email,
            first_name: row.users.first_name,
            middle_name: row.users.middle_name,
            last_name: row.users.last_name,
            supabase_auth_id: row.users.supabase_auth_id,
          }
        : null,
    })),
  };
}

function parseOptionalDate(raw: string | null | undefined): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new Error('Invalid date');
  return d;
}

export async function updateCompanyProfileForPlatform(
  companyId: string,
  input: { business_type?: string | null },
  actorUserId: bigint,
) {
  const existing = await prismaClient.companies.findUnique({
    where: { id: companyId },
    select: { id: true, name: true },
  });
  if (!existing) throw new Error('Company not found');

  const updated = await prismaClient.companies.update({
    where: { id: companyId },
    data: {
      ...(input.business_type !== undefined
        ? { business_type: input.business_type === '' ? null : input.business_type }
        : {}),
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'company.profile.patch',
    resourceType: 'companies',
    resourceId: companyId,
    metadata: { business_type: updated.business_type },
  });

  return { id: updated.id, business_type: updated.business_type };
}

export async function updateCompanyRegistrationApproval(
  companyId: string,
  input: { registration_approval_status: RegistrationApprovalStatus },
  actorUserId: bigint,
) {
  if (!REGISTRATION_APPROVAL_STATUSES.includes(input.registration_approval_status)) {
    throw new Error('Invalid registration_approval_status');
  }

  const existing = await prismaClient.companies.findUnique({
    where: { id: companyId },
    select: { id: true, registration_approval_status: true, billing_status: true },
  });
  if (!existing) {
    throw new Error('Company not found');
  }

  const data: Prisma.companiesUpdateInput = {
    registration_approval_status: input.registration_approval_status,
  };
  if (input.registration_approval_status === 'rejected') {
    data.billing_status = 'canceled';
  }

  const updated = await prismaClient.companies.update({
    where: { id: companyId },
    data,
    select: {
      id: true,
      name: true,
      registration_approval_status: true,
      billing_status: true,
      plan_tier: true,
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'company.registration_approval.update',
    resourceType: 'company',
    resourceId: companyId,
    metadata: {
      from: existing.registration_approval_status,
      to: input.registration_approval_status,
      billing_after: updated.billing_status,
    },
  });

  // Seed default designations when a company is approved for the first time
  if (input.registration_approval_status === 'approved') {
    await createDefaultDesignations(companyId).catch(() => {
      /* non-fatal — designations can be created manually if this fails */
    });
  }

  return updated;
}

export async function updateCompanyBilling(
  companyId: string,
  input: {
    billing_status?: CompanyBillingStatus;
    subscription_current_period_end?: string | null;
    subscription_grace_until?: string | null;
    access_override_note?: string | null;
  },
  actorUserId: bigint,
) {
  const hasAny =
    input.billing_status !== undefined ||
    input.subscription_current_period_end !== undefined ||
    input.subscription_grace_until !== undefined ||
    input.access_override_note !== undefined;
  if (!hasAny) {
    throw new Error('No billing fields to update');
  }

  if (input.billing_status !== undefined && !BILLING_STATUSES.includes(input.billing_status)) {
    throw new Error('Invalid billing_status');
  }

  const existing = await prismaClient.companies.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      billing_status: true,
      subscription_current_period_end: true,
      subscription_grace_until: true,
      access_override_note: true,
    },
  });
  if (!existing) {
    throw new Error('Company not found');
  }

  let periodEnd: Date | null | undefined;
  let grace: Date | null | undefined;
  try {
    periodEnd = parseOptionalDate(input.subscription_current_period_end);
    grace = parseOptionalDate(input.subscription_grace_until);
  } catch {
    throw new Error('Invalid date');
  }

  const data: Prisma.companiesUpdateInput = {};
  if (input.billing_status !== undefined) data.billing_status = input.billing_status;
  if (periodEnd !== undefined) data.subscription_current_period_end = periodEnd;
  if (grace !== undefined) data.subscription_grace_until = grace;
  if (input.access_override_note !== undefined) {
    data.access_override_note = input.access_override_note;
  }

  const updated = await prismaClient.companies.update({
    where: { id: companyId },
    data,
    select: {
      id: true,
      name: true,
      registration_approval_status: true,
      billing_status: true,
      subscription_current_period_end: true,
      subscription_grace_until: true,
      access_override_note: true,
      plan_tier: true,
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'company.billing.update',
    resourceType: 'company',
    resourceId: companyId,
    metadata: {
      from: {
        billing_status: existing.billing_status,
        subscription_current_period_end: existing.subscription_current_period_end,
        subscription_grace_until: existing.subscription_grace_until,
        access_override_note: existing.access_override_note,
      },
      to: {
        billing_status: updated.billing_status,
        subscription_current_period_end: updated.subscription_current_period_end,
        subscription_grace_until: updated.subscription_grace_until,
        access_override_note: updated.access_override_note,
      },
    },
  });

  return updated;
}

export async function listPlatformAudit(input: { take: number; skip: number }) {
  const [rows, total] = await Promise.all([
    prismaClient.platform_audit_log.findMany({
      orderBy: { created_at: 'desc' },
      take: input.take,
      skip: input.skip,
      include: {
        users: {
          select: {
            id: true,
            email: true,
            first_name: true,
            last_name: true,
          },
        },
      },
    }),
    prismaClient.platform_audit_log.count(),
  ]);

  const items = rows.map((row) => ({
    id: row.id.toString(),
    actor_user_id: row.actor_user_id != null ? row.actor_user_id.toString() : null,
    action: row.action,
    resource_type: row.resource_type,
    resource_id: row.resource_id,
    metadata: row.metadata,
    created_at: row.created_at,
    actor: row.users
      ? {
          id: row.users.id.toString(),
          email: row.users.email,
          first_name: row.users.first_name,
          last_name: row.users.last_name,
        }
      : null,
  }));

  return { items, total };
}

export async function deleteCompanyForPlatform(companyId: string, actorUserId: bigint) {
  const existing = await prismaClient.companies.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, registration_approval_status: true, billing_status: true },
  });
  if (!existing) {
    throw new Error('Company not found');
  }

  await prismaClient.$transaction([
    prismaClient.company_admin.deleteMany({ where: { company_id: companyId } }),
    prismaClient.invitations.deleteMany({ where: { company_id: companyId } }),
    prismaClient.user_company_memberships.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_group.deleteMany({ where: { groups: { company_id: companyId } } }),
    prismaClient.groups.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_role.deleteMany({ where: { roles: { company_id: companyId } } }),
    prismaClient.roles_details.deleteMany({ where: { roles: { company_id: companyId } } }),
    prismaClient.roles.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_attendance.deleteMany({ where: { roster_templates: { company_id: companyId } } }),
    prismaClient.user_roster.deleteMany({ where: { roster_templates: { company_id: companyId } } }),
    prismaClient.roster_templates.deleteMany({ where: { company_id: companyId } }),

    prismaClient.training_library_attachments.deleteMany({
      where: { training_library: { company_id: companyId } },
    }),
    prismaClient.training_library.deleteMany({ where: { company_id: companyId } }),

    prismaClient.information_library_attachments.deleteMany({
      where: { information_library: { company_id: companyId } },
    }),
    prismaClient.information_library.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_documents.deleteMany({ where: { document_library: { company_id: companyId } } }),
    prismaClient.document_library.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_inventory.deleteMany({
      where: { inventory_items: { inventory_templates: { company_id: companyId } } },
    }),
    prismaClient.inventory_details.deleteMany({ where: { inventory_templates: { company_id: companyId } } }),
    prismaClient.inventory_items.deleteMany({ where: { inventory_templates: { company_id: companyId } } }),
    prismaClient.inventory_templates.deleteMany({ where: { company_id: companyId } }),

    prismaClient.chat_rooms.deleteMany({ where: { company_id: companyId } }),

    prismaClient.user_details.updateMany({ where: { company_id: companyId }, data: { company_id: null } }),
    prismaClient.companies.delete({ where: { id: companyId } }),
  ]);

  await writePlatformAudit({
    actorUserId,
    action: 'company.delete',
    resourceType: 'company',
    resourceId: companyId,
    metadata: {
      name: existing.name,
      previous_registration_approval_status: existing.registration_approval_status,
      previous_billing_status: existing.billing_status,
    },
  });

  return { ok: true };
}

async function deleteSupabaseAuthUserById(supabaseAuthId: string) {
  await supabaseAdmin.auth.admin.deleteUser(supabaseAuthId);
}

async function cleanupAppUser(userId: bigint, options?: { invitationEmail?: string | null }) {
  const invitationEmail = options?.invitationEmail?.trim();
  const steps: Prisma.PrismaPromise<unknown>[] = [];

  if (invitationEmail) {
    steps.push(
      prismaClient.invitations.deleteMany({
        where: { email: { equals: invitationEmail, mode: 'insensitive' } },
      }),
    );
  }

  steps.push(
    prismaClient.platform_staff.deleteMany({ where: { user_id: userId } }),
    prismaClient.user_company_memberships.deleteMany({ where: { user_id: userId } }),
    prismaClient.worker_platform_profiles.deleteMany({ where: { user_id: userId } }),
    prismaClient.company_admin.deleteMany({ where: { user_id: userId } }),
    prismaClient.chat_participants.deleteMany({ where: { user_id: userId } }),
    prismaClient.message_reads.deleteMany({ where: { user_id: userId } }),
    prismaClient.messages.deleteMany({ where: { sender_id: userId } }),
    prismaClient.task_assignment_logs.deleteMany({
      where: { OR: [{ user_id: userId }, { assigned_by: userId }] },
    }),
    prismaClient.task_assignments.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.task_completion_logs.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.tasks.updateMany({ where: { completed_by: userId }, data: { completed_by: null } }),
    prismaClient.user_attendance.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.user_details.deleteMany({ where: { user_id: userId } }),
    prismaClient.user_documents.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.user_group.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.user_inventory.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.inventory_assignment_logs.deleteMany({
      where: { OR: [{ user_id: userId }, { assigned_by: userId }] },
    }),
    prismaClient.user_role.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.user_roster.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.users_tax_information.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.users_bank_details.updateMany({ where: { user_id: userId }, data: { user_id: null } }),
    prismaClient.platform_audit_log.updateMany({
      where: { actor_user_id: userId },
      data: { actor_user_id: null },
    }),
    prismaClient.attachments.deleteMany({ where: { uploaded_by: userId } }),
    prismaClient.chat_rooms.updateMany({ where: { created_by: userId }, data: { created_by: null } }),
    prismaClient.users.delete({ where: { id: userId } }),
  );

  await prismaClient.$transaction(steps);
}

export async function deleteUserAccountForPlatform(userId: bigint, actorUserId: bigint) {
  if (userId === actorUserId) {
    throw new Error('Cannot delete your own account');
  }

  const existing = await prismaClient.users.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      supabase_auth_id: true,
      platform_staff: { select: { id: true, role: true } },
    },
  });
  if (!existing) throw new Error('User not found');
  if (existing.platform_staff) {
    throw new Error('Cannot delete platform staff account');
  }

  const emailForInvites = existing.email ? normalizePlatformEmail(existing.email) : null;
  await cleanupAppUser(existing.id, { invitationEmail: emailForInvites });

  if (existing.supabase_auth_id) {
    try {
      await deleteSupabaseAuthUserById(existing.supabase_auth_id);
    } catch {
      /* auth user may already be deleted */
    }
  }

  await writePlatformAudit({
    actorUserId,
    action: 'user.account.delete',
    resourceType: 'user',
    resourceId: existing.id.toString(),
    metadata: {
      email: existing.email,
      supabase_auth_id: existing.supabase_auth_id,
    },
  });

  return { ok: true };
}

/**
 * Remove the user from the app and Supabase Auth, then block their email from signing up again.
 * For a full removal that allows the same email to register later, use {@link deleteUserAccountForPlatform}.
 */
export async function banUserAccountForPlatform(
  userId: bigint,
  actorUserId: bigint,
  reason?: string | null,
) {
  if (userId === actorUserId) {
    throw new Error('Cannot ban your own account');
  }

  const existing = await prismaClient.users.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      supabase_auth_id: true,
      platform_staff: { select: { id: true, role: true } },
    },
  });
  if (!existing) throw new Error('User not found');
  if (existing.platform_staff) {
    throw new Error('Cannot ban platform staff account');
  }

  const normalizedEmail = existing.email ? normalizePlatformEmail(existing.email) : '';
  if (!normalizedEmail) {
    throw new Error('User has no email; ban by email is not possible');
  }

  await cleanupAppUser(existing.id, { invitationEmail: normalizedEmail });

  if (existing.supabase_auth_id) {
    try {
      await deleteSupabaseAuthUserById(existing.supabase_auth_id);
    } catch {
      /* auth user may already be deleted */
    }
  }

  await prismaClient.platform_banned_emails.upsert({
    where: { email: normalizedEmail },
    create: {
      email: normalizedEmail,
      reason: reason?.trim() || null,
      created_by_user_id: actorUserId,
    },
    update: {
      reason: reason?.trim() || null,
    },
  });

  await writePlatformAudit({
    actorUserId,
    action: 'user.account.ban',
    resourceType: 'user',
    resourceId: existing.id.toString(),
    metadata: {
      email: normalizedEmail,
      supabase_auth_id: existing.supabase_auth_id,
      reason: reason?.trim() || null,
    },
  });

  return { ok: true as const };
}
