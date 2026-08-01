import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prismaClient } from '../../prisma/client';
import { supabaseAdmin } from '../../supabase/admin';
import {
  mergeAndNormalizeDocumentsSettings,
  parseCompanyDocumentsSettings,
  type CompanyDocumentsSettingsInput,
} from './company-documents-settings';
import { assertEmailNotBanned } from '../platform/banned-email.service';
import { listWorkerPoolForEmployer } from '../platform/workers.service';
import { fetchVerifiedSupabaseProfile } from './supabase-auth-user';
import { haversineDistanceMeters, parseRosterLocationJson, utcDayRange } from '../../lib/geo';
import { createDefaultDesignations } from '../platform/platform.service';

type RegisterCompanyFromSupabaseInput = {
  supabaseUserId: string;
  company: {
    name: string;
    abn: string;
    suburb: string;
  };
  adminExtra?: {
    middleName?: string;
    phoneNumber?: string;
    address?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  additionalAdmins?: Array<{
    firstName?: string;
    lastName?: string;
    email?: string;
    phoneNumber?: string;
  }>;
  consents?: {
    privacyPolicy?: boolean;
    termsAndConditions?: boolean;
  };
};

/** International E.164: + then country code and digits (max 15 digits total). */
function assertE164Phone(phone: string, label = 'Phone number') {
  const t = phone.trim();
  if (!/^\+[1-9]\d{1,14}$/.test(t)) {
    throw new Error(
      `${label} must be in E.164 format (e.g. +61412345678). Include country code and leading +.`,
    );
  }
}

/** Best-effort E.164 (AU mobile patterns) before strict validation. */
function normalizePhoneToE164(raw: string): string | null {
  const t = raw.trim().replace(/[\s\-().]/g, '');
  if (!t) return null;
  if (/^\+[1-9]\d{1,14}$/.test(t)) return t;
  if (/^0(4\d{8})$/.test(t)) return `+61${t.slice(1)}`;
  if (/^4\d{8}$/.test(t)) return `+61${t}`;
  return null;
}

type RegistrationLeadInput = {
  email: string;
  phoneNumber: string;
};

type CreateTeamUserInput = {
  actorEmail: string;
  companyId: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  password: string;
  role: 'admin' | 'supervisor' | 'accountant' | 'employee';
  phoneNumber?: string;
  dob?: string;
  gender?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  jobType?: string;
  medicalCondition?: string;
  incidentHistory?: string;
  code?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  inviteTags?: Record<string, string[]>;
  designationId?: string;
};

type InviteExistingUserToCompanyInput = {
  actorEmail: string;
  companyId: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  role: 'admin' | 'supervisor' | 'accountant' | 'employee';
  designationId?: string;
  phoneNumber?: string;
  inviteTags?: Record<string, string[]>;
};

function normalizeInviteSystemRole(
  raw: string | null | undefined,
): 'admin' | 'supervisor' | 'accountant' | 'employee' {
  const r = String(raw ?? 'employee')
    .toLowerCase()
    .trim();

  // Map legacy roles
  if (r === 'user') return 'employee';
  if (r === 'manager') return 'supervisor';

  if (r === 'admin' || r === 'supervisor' || r === 'accountant' || r === 'employee') return r;
  return 'employee';
}

async function deleteSupabaseAuthUser(supabaseUserId: string) {
  await supabaseAdmin.auth.admin.deleteUser(supabaseUserId);
}

async function getLocalUserByEmail(email: string) {
  const normalized = email.toLowerCase();
  const users = await prismaClient.users.findMany({
    where: { email: { equals: normalized, mode: 'insensitive' } },
    take: 1,
  });
  return users[0] ?? null;
}

async function getLocalUserBySupabaseId(supabaseUserId: string) {
  return prismaClient.users.findFirst({
    where: { supabase_auth_id: supabaseUserId },
  });
}

function formatDobOut(value: Date | null | undefined): string | null {
  if (!value) return null;
  const x = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(x.getTime())) return null;
  return x.toISOString().slice(0, 10);
}

/** Company-scoped row first, then global (`company_id` null), then any. */
async function getEmployeeDetailRowForProfile(userId: bigint, companyId?: string | null) {
  if (companyId) {
    const row = await prismaClient.user_details.findFirst({
      where: { user_id: userId, company_id: companyId },
      orderBy: { id: 'desc' },
    });
    if (row) return row;
  }
  const globalRow = await prismaClient.user_details.findFirst({
    where: { user_id: userId, company_id: null },
    orderBy: { id: 'desc' },
  });
  if (globalRow) return globalRow;
  return prismaClient.user_details.findFirst({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
  });
}

type EmployeeProfileDetailsInput = {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  phoneNumber?: string;
  dateOfBirth?: string | null;
  gender?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
};

/** Mobile job-seekers: visible in platform worker pool. Platform staff never appear in the pool. */
async function syncWorkerPoolProfileForMobileJobSeeker(
  userId: bigint,
  extras?: { headline?: string; skills?: string[]; availabilityNote?: string },
) {
  const staff = await prismaClient.platform_staff.findUnique({
    where: { user_id: userId },
  });
  if (staff) {
    await prismaClient.worker_platform_profiles.deleteMany({ where: { user_id: userId } });
    return;
  }

  const headline =
    extras?.headline !== undefined ? extras.headline.trim().slice(0, 255) || null : undefined;
  const availabilityNote =
    extras?.availabilityNote !== undefined
      ? extras.availabilityNote.trim().slice(0, 500) || null
      : undefined;
  const skills =
    extras?.skills !== undefined
      ? extras.skills.map((s) => s.trim()).filter(Boolean).slice(0, 50)
      : undefined;

  await prismaClient.worker_platform_profiles.upsert({
    where: { user_id: userId },
    create: {
      user_id: userId,
      visible_to_employers: true,
      headline: headline ?? null,
      skills: skills ?? [],
      availability_note: availabilityNote ?? null,
    },
    update: {
      visible_to_employers: true,
      updated_at: new Date(),
      ...(headline !== undefined ? { headline } : {}),
      ...(skills !== undefined ? { skills } : {}),
      ...(availabilityNote !== undefined ? { availability_note: availabilityNote } : {}),
    },
  });
}

async function upsertRegistrationLeadCore(input: RegistrationLeadInput) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedPhone = input.phoneNumber.trim();

  if (!normalizedEmail) {
    throw new Error('Email is required');
  }
  if (!normalizedPhone) {
    throw new Error('Phone number is required');
  }
  assertE164Phone(normalizedPhone);

  await assertEmailNotBanned(normalizedEmail);

  const existingUser = await getLocalUserByEmail(normalizedEmail);
  if (existingUser) {
    throw new Error('This email is already registered');
  }

  const existingLead = await prismaClient.invitations.findFirst({
    where: { email: normalizedEmail, status: 'registration_lead' },
    orderBy: { id: 'desc' },
  });

  if (existingLead) {
    const updated = await prismaClient.invitations.update({
      where: { id: existingLead.id },
      data: { phone: normalizedPhone, sent_at: new Date() },
    });
    return { leadId: Number(updated.id), email: updated.email, phone: updated.phone };
  }

  const created = await prismaClient.invitations.create({
    data: {
      email: normalizedEmail,
      phone: normalizedPhone,
      status: 'registration_lead',
      sent_at: new Date(),
    },
  });

  return { leadId: Number(created.id), email: created.email, phone: created.phone };
}

export async function assertCompanyAdmin(actorEmail: string, companyId: string) {
  const actor = await getLocalUserByEmail(actorEmail);
  if (!actor) {
    throw new Error('Authenticated user does not exist in app database');
  }

  const details = await prismaClient.user_details.findFirst({
    where: { user_id: actor.id, company_id: companyId, systemrole: 'admin' },
  });
  const admin = await prismaClient.company_admin.findFirst({
    where: { company_id: companyId, user_id: actor.id, is_deleted: { not: true } },
  });

  if (!details || !admin) {
    throw new Error('Only company admins can perform this action');
  }

  return actor;
}

export const authService = {
  async upsertRegistrationLeadForSupabaseUser(supabaseUserId: string, appPhoneE164?: string) {
    const profile = await fetchVerifiedSupabaseProfile(supabaseUserId);
    const email = profile.email.trim().toLowerCase();
    if (!email) {
      throw new Error('Could not read email from Supabase user');
    }
    const phone = profile.phoneE164?.trim() || appPhoneE164?.trim();
    if (!phone) {
      throw new Error('Phone number is required');
    }
    assertE164Phone(phone);
    return upsertRegistrationLeadCore({
      email,
      phoneNumber: phone,
    });
  },

  async upsertRegistrationLead(input: RegistrationLeadInput) {
    return upsertRegistrationLeadCore(input);
  },

  async registerCompanyFromSupabaseSession(input: RegisterCompanyFromSupabaseInput) {
    const profile = await fetchVerifiedSupabaseProfile(input.supabaseUserId);
    const extra = input.adminExtra ?? {};
    const phone = profile.phoneE164?.trim() || extra.phoneNumber?.trim();
    if (!phone) {
      throw new Error('Phone number is required');
    }
    assertE164Phone(phone);

    const primaryEmail = profile.email.trim().toLowerCase();
    await assertEmailNotBanned(primaryEmail);

    const existingByEmail = await getLocalUserByEmail(profile.email);
    const existingBySb = await getLocalUserBySupabaseId(input.supabaseUserId);
    if (existingByEmail && existingBySb && existingByEmail.id !== existingBySb.id) {
      throw new Error('This email is linked to a different account. Please contact support.');
    }
    const existingUser = existingBySb ?? existingByEmail ?? null;

    const normalizedAdditionalAdmins = (input.additionalAdmins ?? [])
      .map((m) => ({
        firstName: m.firstName?.trim(),
        lastName: m.lastName?.trim(),
        email: m.email?.trim().toLowerCase(),
        phoneNumber: m.phoneNumber?.trim(),
      }))
      .filter((m) => m.firstName || m.lastName || m.email || m.phoneNumber);

    for (const m of normalizedAdditionalAdmins) {
      if (!m.firstName || !m.lastName || !m.email || !m.phoneNumber) {
        throw new Error('Each additional admin must include first name, last name, email, and phone number');
      }
      assertE164Phone(m.phoneNumber, 'Additional admin phone number');
      await assertEmailNotBanned(m.email);
    }

    const result = await prismaClient.$transaction(async (tx) => {
      const user = existingUser
        ? await tx.users.update({
            where: { id: existingUser.id },
            data: {
              supabase_auth_id: existingUser.supabase_auth_id || input.supabaseUserId,
              email: profile.email,
              first_name: profile.firstName,
              middle_name: extra.middleName?.trim() || null,
              last_name: profile.lastName,
              company_owner: true,
            },
          })
        : await tx.users.create({
            data: {
              supabase_auth_id: input.supabaseUserId,
              email: profile.email,
              first_name: profile.firstName,
              middle_name: extra.middleName?.trim() || null,
              last_name: profile.lastName,
              company_owner: true,
            },
          });

      const existingUserDetail = await tx.user_details.findFirst({
        where: { user_id: user.id },
        orderBy: { id: 'desc' },
      });
      const existingCompanyAdmin = await tx.company_admin.findFirst({
        where: { user_id: user.id, is_deleted: { not: true } },
        orderBy: { id: 'desc' },
      });
      const existingCompanyId = existingUserDetail?.company_id || existingCompanyAdmin?.company_id || null;

      let company;
      if (existingCompanyId) {
        const foundCompany = await tx.companies.findUnique({ where: { id: existingCompanyId } });
        if (!foundCompany) {
          throw new Error('Existing company record is invalid. Please contact support.');
        }
        company = await tx.companies.update({
          where: { id: existingCompanyId },
          data: {
            name: input.company.name.trim(),
            abn: input.company.abn.trim(),
            suburb: input.company.suburb.trim(),
            registration_approval_status: 'pending_review',
            billing_status: 'unpaid',
            registration_completed_at: new Date(),
            ...(input.consents
              ? {
                  registration_consents_json: {
                    privacyPolicy: Boolean(input.consents.privacyPolicy),
                    termsAndConditions: Boolean(input.consents.termsAndConditions),
                  },
                }
              : {}),
          },
        });
      } else {
        company = await tx.companies.create({
          data: {
            name: input.company.name.trim(),
            abn: input.company.abn.trim(),
            suburb: input.company.suburb.trim(),
            registration_approval_status: 'pending_review',
            billing_status: 'unpaid',
            registration_completed_at: new Date(),
            ...(input.consents
              ? {
                  registration_consents_json: {
                    privacyPolicy: Boolean(input.consents.privacyPolicy),
                    termsAndConditions: Boolean(input.consents.termsAndConditions),
                  },
                }
              : {}),
          },
        });
      }

      const userDetailForCompany = await tx.user_details.findFirst({
        where: { user_id: user.id, company_id: company.id },
      });
      if (userDetailForCompany) {
        await tx.user_details.update({
          where: { id: userDetailForCompany.id },
          data: {
            phone_number: phone,
            address: extra.address?.trim() || null,
            city: extra.city?.trim() || null,
            state: extra.state?.trim() || null,
            postal_code: extra.postalCode?.trim() || null,
            country: extra.country?.trim() || null,
            profile_completed: true,
            systemrole: 'admin',
            status: 'active',
          },
        });
      } else {
        await tx.user_details.create({
          data: {
            user_id: user.id,
            phone_number: phone,
            address: extra.address?.trim() || null,
            city: extra.city?.trim() || null,
            state: extra.state?.trim() || null,
            postal_code: extra.postalCode?.trim() || null,
            country: extra.country?.trim() || null,
            company_id: company.id,
            profile_completed: true,
            systemrole: 'admin',
            status: 'active',
          },
        });
      }

      const adminRecord = await tx.company_admin.findFirst({
        where: { company_id: company.id, user_id: user.id },
      });
      if (adminRecord) {
        await tx.company_admin.update({
          where: { id: adminRecord.id },
          data: { is_deleted: false, deleted_at: null },
        });
      } else {
        await tx.company_admin.create({
          data: {
            company_id: company.id,
            user_id: user.id,
            is_deleted: false,
          },
        });
      }

      const membership = await tx.user_company_memberships.findFirst({
        where: { user_id: user.id, company_id: company.id },
      });
      if (membership) {
        await tx.user_company_memberships.update({
          where: { id: membership.id },
          data: { status: 'active', ended_at: null },
        });
      } else {
        await tx.user_company_memberships.create({
          data: {
            user_id: user.id,
            company_id: company.id,
            status: 'active',
          },
        });
      }

      if (normalizedAdditionalAdmins.length > 0) {
        await tx.invitations.createMany({
          data: normalizedAdditionalAdmins.map((m) => ({
            company_id: company.id,
            email: m.email,
            phone: m.phoneNumber,
            status: 'pending_admin_review',
            sent_at: new Date(),
            invitee_first_name: m.firstName || null,
            invitee_last_name: m.lastName || null,
          })),
        });
      }

      await tx.invitations.updateMany({
        where: {
          email: profile.email.trim().toLowerCase(),
          status: 'registration_lead',
        },
        data: {
          status: 'registration_converted',
          company_id: company.id,
        },
      });

      return { company, user };
    },
    {
      maxWait: 10000,
      timeout: 30000,
    });

    // Seed default designations immediately
    await createDefaultDesignations(result.company.id).catch((e) => {
      console.error('[Seeding] Failed to seed default designations for new company:', e);
    });

    return {
      companyId: result.company.id,
      companyName: result.company.name,
      registrationApprovalStatus: result.company.registration_approval_status,
      billingStatus: result.company.billing_status,
      userId: Number(result.user.id),
      email: result.user.email,
      supabaseUserId: input.supabaseUserId,
    };
  },

  async createTeamUser(input: CreateTeamUserInput) {
    await assertCompanyAdmin(input.actorEmail, input.companyId);

    if (input.phoneNumber?.trim()) {
      assertE164Phone(input.phoneNumber.trim());
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    await assertEmailNotBanned(normalizedEmail);
    const existingUser = await getLocalUserByEmail(normalizedEmail);
    if (existingUser) {
      throw new Error('User email is already registered');
    }

    const pwd = input.password.trim() || randomBytes(12).toString('hex');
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

    try {
      const result = await prismaClient.$transaction(async (tx) => {
        const created = await tx.users.create({
          data: {
            supabase_auth_id: supabaseUserId,
            email: normalizedEmail,
            first_name: input.firstName.trim(),
            middle_name: input.middleName?.trim() || null,
            last_name: input.lastName.trim(),
            company_owner: false,
          },
        });

        await tx.user_details.create({
          data: {
            user_id: created.id,
            company_id: input.companyId,
            systemrole: input.role,
            phone_number: input.phoneNumber?.trim() || null,
            profile_completed: false,
            status: 'invited',
            dob: input.dob ? new Date(input.dob) : null,
            gender: input.gender?.trim() || null,
            address: input.address?.trim() || null,
            city: input.city?.trim() || null,
            state: input.state?.trim() || null,
            postal_code: input.postalCode?.trim() || null,
            country: input.country?.trim() || null,
            job_type: input.designationId || input.jobType?.trim() || null,
            medical_condition: input.medicalCondition?.trim() || null,
            incident_history: input.incidentHistory?.trim() || null,
            code: input.code?.trim() || null,
            emergency_contact_name: input.emergencyContactName?.trim() || null,
            emergency_conact_number: input.emergencyContactPhone?.trim() || null,
          },
        });

        if (input.role === 'admin') {
          await tx.company_admin.create({
            data: { company_id: input.companyId, user_id: created.id, is_deleted: false },
          });
        }

        await tx.user_company_memberships.create({
          data: {
            user_id: created.id,
            company_id: input.companyId,
            status: 'invited',
          },
        });

        const invitation = await tx.invitations.create({
          data: {
            email: normalizedEmail,
            phone: input.phoneNumber?.trim() || null,
            company_id: input.companyId,
            status: 'pending_employee_join',
            sent_at: new Date(),
            invitee_first_name: input.firstName.trim(),
            invitee_last_name: input.lastName.trim(),
            invited_systemrole: input.role,
            designation_id: input.designationId || null,
          },
        });

        return { user: created, invitation };
      });

      return {
        userId: Number(result.user.id),
        email: result.user.email,
        supabaseUserId,
        inviteId: Number(result.invitation.id),
        inviteEmail: result.invitation.email,
        invitePhone: result.invitation.phone,
        inviteStatus: result.invitation.status,
        inviteTags: input.inviteTags ?? {},
      };
    } catch (error) {
      await deleteSupabaseAuthUser(supabaseUserId);
      throw error;
    }
  },

  /**
   * User already has a WhiteFleet account: only create a company join invitation.
   * They accept in the mobile app (`pending_employee_join` → memberships + user_details).
   */
  async inviteExistingUserToCompany(input: InviteExistingUserToCompanyInput) {
    await assertCompanyAdmin(input.actorEmail, input.companyId);

    if (input.phoneNumber?.trim()) {
      assertE164Phone(input.phoneNumber.trim());
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    await assertEmailNotBanned(normalizedEmail);

    const existingUser = await getLocalUserByEmail(normalizedEmail);
    if (!existingUser) {
      throw new Error('No WhiteFleet account exists for this email. Use the standard invite to create a new account.');
    }

    const activeMember = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: existingUser.id, company_id: input.companyId, status: 'active' },
    });
    if (activeMember) {
      throw new Error('User is already a member of this company');
    }

    const existingPending = await prismaClient.invitations.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        company_id: input.companyId,
        status: 'pending_employee_join',
      },
    });

    const invitation = existingPending
      ? await prismaClient.invitations.update({
          where: { id: existingPending.id },
          data: {
            sent_at: new Date(),
            phone: input.phoneNumber?.trim() || existingPending.phone,
            invitee_first_name: input.firstName.trim(),
            invitee_last_name: input.lastName.trim(),
            invited_systemrole: input.role,
            designation_id: input.designationId || existingPending.designation_id,
          },
        })
      : await prismaClient.invitations.create({
          data: {
            email: normalizedEmail,
            phone: input.phoneNumber?.trim() || null,
            company_id: input.companyId,
            status: 'pending_employee_join',
            sent_at: new Date(),
            invitee_first_name: input.firstName.trim(),
            invitee_last_name: input.lastName.trim(),
            invited_systemrole: input.role,
            designation_id: input.designationId || null,
          },
        });

    return {
      userId: Number(existingUser.id),
      inviteId: Number(invitation.id),
      inviteEmail: invitation.email ?? normalizedEmail,
      invitePhone: invitation.phone,
      inviteStatus: invitation.status,
      inviteMode: 'existing_user' as const,
      inviteTags: input.inviteTags,
    };
  },

  async getCompanyProfile(supabaseUserId: string) {
    const { user, companyId, userDetail } = await resolveCompanyAdminProfileScope(supabaseUserId);
    const company = await prismaClient.companies.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        abn: true,
        suburb: true,
        logo: true,
        business_type: true,
        company_documents_settings_json: true,
      },
    });
    if (!company) {
      throw new Error('Company not found');
    }

    const documentsSettings = parseCompanyDocumentsSettings(company.company_documents_settings_json);

    return {
      company: {
        id: company.id,
        name: company.name,
        abn: company.abn,
        suburb: company.suburb,
        logo: company.logo ?? '',
        businessType: company.business_type ?? null,
      },
      contact: {
        email: user.email,
        phone: userDetail.phone_number ?? '',
        fax: '',
        website: '',
        address: userDetail.address ?? '',
        city: userDetail.city ?? '',
        state: userDetail.state ?? '',
        postalCode: userDetail.postal_code ?? '',
        country: userDetail.country ?? '',
      },
      documentsSettings,
    };
  },

  async updateCompanyProfile(
    supabaseUserId: string,
    input: {
      company: {
        name: string;
        abn: string;
        suburb: string;
        logo?: string | null;
        businessType?: string | null;
      };
      contact: {
        phone?: string | null;
        address?: string | null;
        city?: string | null;
        state?: string | null;
        postalCode?: string | null;
        country?: string | null;
      };
      documentsSettings?: CompanyDocumentsSettingsInput;
    },
  ) {
    const { companyId, userDetail } = await resolveCompanyAdminProfileScope(supabaseUserId);

    const name = input.company.name.trim();
    const abn = input.company.abn.trim();
    const suburb = input.company.suburb.trim();
    if (!name || !abn || !suburb) {
      throw new Error('Company name, ABN, and suburb are required');
    }

    const phoneRaw = input.contact.phone?.trim() || '';
    if (phoneRaw) {
      assertE164Phone(phoneRaw);
    }

    const logoVal = input.company.logo;
    const logoData =
      logoVal === undefined ? undefined : logoVal === '' || logoVal === null ? null : String(logoVal).trim() || null;

    const businessTypeRaw = input.company.businessType;
    const businessTypeData =
      businessTypeRaw === undefined
        ? undefined
        : businessTypeRaw === '' || businessTypeRaw === null
          ? null
          : String(businessTypeRaw).trim().slice(0, 64) || null;

    const existingRow = await prismaClient.companies.findUnique({
      where: { id: companyId },
      select: { company_documents_settings_json: true },
    });
    const nextDocumentsSettings = mergeAndNormalizeDocumentsSettings(
      existingRow?.company_documents_settings_json,
      input.documentsSettings,
    );
    const documentsJsonUpdate: { company_documents_settings_json: Prisma.InputJsonValue } | Record<
      string,
      never
    > =
      nextDocumentsSettings != null
        ? { company_documents_settings_json: nextDocumentsSettings as unknown as Prisma.InputJsonValue }
        : {};

    await prismaClient.$transaction(async (tx) => {
      await tx.companies.update({
        where: { id: companyId },
        data: {
          name,
          abn,
          suburb,
          ...(logoData !== undefined ? { logo: logoData } : {}),
          ...(businessTypeData !== undefined ? { business_type: businessTypeData } : {}),
          ...documentsJsonUpdate,
        },
      });

      await tx.user_details.update({
        where: { id: userDetail.id },
        data: {
          phone_number: phoneRaw || null,
          address: input.contact.address?.trim() || null,
          city: input.contact.city?.trim() || null,
          state: input.contact.state?.trim() || null,
          postal_code: input.contact.postalCode?.trim() || null,
          country: input.contact.country?.trim() || null,
        },
      });
    });

    return authService.getCompanyProfile(supabaseUserId);
  },

  async ensureEmployeeProfile(
    supabaseUserId: string,
    input: {
      phone?: string;
      firstName?: string;
      lastName?: string;
      headline?: string;
      skills?: string[];
      availabilityNote?: string;
      inviteToken?: string;
    },
  ) {
    const profile = await fetchVerifiedSupabaseProfile(supabaseUserId);
    const email = profile.email.trim().toLowerCase();

    try {
      await assertEmailNotBanned(email);
    } catch (e) {
      try {
        await supabaseAdmin.auth.admin.deleteUser(supabaseUserId);
      } catch {
        /* ignore */
      }
      throw e;
    }

    // ── Create/update the local users row FIRST (before phone validation)
    // so that subsequent API calls don't get "User not found" errors.
    let user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      const existingByEmail = await getLocalUserByEmail(email);
      if (existingByEmail) {
        user = await prismaClient.users.update({
          where: { id: existingByEmail.id },
          data: {
            supabase_auth_id: supabaseUserId,
            first_name: existingByEmail.first_name || input.firstName?.trim() || profile.firstName || null,
            last_name: existingByEmail.last_name || input.lastName?.trim() || profile.lastName || null,
          },
        });
      } else {
        user = await prismaClient.users.create({
          data: {
            supabase_auth_id: supabaseUserId,
            email,
            first_name: input.firstName?.trim() || profile.firstName || null,
            last_name: input.lastName?.trim() || profile.lastName || null,
            company_owner: false,
          },
        });
      }
    } else {
      await prismaClient.users.update({
        where: { id: user.id },
        data: {
          first_name: input.firstName?.trim() || user.first_name,
          last_name: input.lastName?.trim() || user.last_name,
        },
      });
    }

    // ── Resolve phone — optional at this stage (worker fills it in profile-setup)
    const rawPhone = (input.phone?.trim() || profile.phoneE164?.trim()) ?? '';
    const resolvedPhone = rawPhone ? normalizePhoneToE164(rawPhone) ?? rawPhone : null;
    if (resolvedPhone) {
      try { assertE164Phone(resolvedPhone); } catch { /* store as-is, validation happens on profile-setup */ }
    }

    const existingGlobal = await prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: null },
    });

    if (existingGlobal) {
      if (resolvedPhone) {
        await prismaClient.user_details.update({
          where: { id: existingGlobal.id },
          data: { phone_number: resolvedPhone },
        });
      }
    } else {
      await prismaClient.user_details.create({
        data: {
          user_id: user.id,
          company_id: null,
          systemrole: 'employee',
          phone_number: resolvedPhone || null,
          profile_completed: false,
          status: 'active',
        },
      });
    }

    // ── If invite token present, try to link it to this new user
    if (input.inviteToken) {
      await prismaClient.invitations.updateMany({
        where: { invitation_token: input.inviteToken, status: 'pending_employee_join' },
        data: { sent_at: new Date() }, // token still valid — worker must accept from app
      });
    }

    await syncWorkerPoolProfileForMobileJobSeeker(user.id, {
      headline: input.headline,
      skills: input.skills,
      availabilityNote: input.availabilityNote,
    });

    return { userId: Number(user.id), email: user.email };
  },

  async getEmployeeWorkContext(supabaseUserId: string, supabaseEmail?: string | null) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);

    // Even without a local profile, surface pending invitations using the Supabase JWT email
    // so the worker can see and accept their invite before completing their profile.
    if (!user) {
      const fallbackEmail = (supabaseEmail ?? '').trim().toLowerCase();
      if (!fallbackEmail) {
        return { needsProfile: true, memberships: [], pendingInvitations: [] };
      }

      const rawInvites = await prismaClient.invitations.findMany({
        where: {
          email: { equals: fallbackEmail, mode: 'insensitive' },
          company_id: { not: null },
          status: 'pending_employee_join',
        },
        include: { companies: { select: { id: true, name: true, logo: true } } },
      });
      const now = new Date();
      const pendingInvitations = rawInvites
        .filter((inv) => {
          if (!inv.company_id) return false;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const expiresAt = (inv as any).expires_at as Date | null | undefined;
          if (expiresAt && expiresAt < now) return false;
          return true;
        })
        .map((i) => ({
          invitationId: Number(i.id),
          companyId: i.company_id as string,
          companyName: i.companies?.name ?? '',
          logo: i.companies?.logo ?? null,
          inviteeFirstName: i.invitee_first_name,
          inviteeLastName: i.invitee_last_name,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          expiresAt: ((i as any).expires_at as Date | null)?.toISOString() ?? null,
        }));

      return { needsProfile: true, memberships: [], pendingInvitations };
    }

    const email = (user.email ?? '').trim().toLowerCase();

    const memberships = await prismaClient.user_company_memberships.findMany({
      where: { user_id: user.id, status: 'active' },
      include: {
        companies: { select: { id: true, name: true, logo: true } },
      },
    });

    const mapped = memberships.map((m) => ({
      companyId: m.company_id,
      companyName: m.companies?.name ?? '',
      logo: m.companies?.logo ?? null,
      membershipId: Number(m.id),
    }));

    /** Invitations created for “invite by email” before the employee joins (dashboard / admin tooling). */
    const pendingInvitationsRaw = await prismaClient.invitations.findMany({
      where: {
        email: { equals: email, mode: 'insensitive' },
        company_id: { not: null },
        status: 'pending_employee_join',
      },
      include: { companies: { select: { id: true, name: true, logo: true } } },
    });

    const now = new Date();
    const pendingInvitations = pendingInvitationsRaw
      .filter((inv) => {
        if (!inv.company_id) return false;
        // Lazy expiry check: honour expires_at if the column exists (post-migration)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const expiresAt = (inv as any).expires_at as Date | null | undefined;
        if (expiresAt && expiresAt < now) return false;
        return !memberships.some((m) => m.company_id === inv.company_id);
      })
      .map((i) => ({
        invitationId: Number(i.id),
        companyId: i.company_id as string,
        companyName: i.companies?.name ?? '',
        logo: i.companies?.logo ?? null,
        inviteeFirstName: i.invitee_first_name,
        inviteeLastName: i.invitee_last_name,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expiresAt: ((i as any).expires_at as Date | null)?.toISOString() ?? null,
      }));

    return {
      needsProfile: false,
      userId: Number(user.id),
      email: user.email,
      memberships: mapped,
      pendingInvitations,
    };
  },

  async getEmployeeProfileDetails(supabaseUserId: string, companyId?: string | null) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      throw new Error('Complete your profile in the app first.');
    }
    const cid = companyId?.trim() || null;
    if (cid) {
      const ok = await prismaClient.user_company_memberships.findFirst({
        where: { user_id: user.id, company_id: cid, status: 'active' },
      });
      if (!ok) {
        throw new Error('Not a member of this company');
      }
    }
    const detail = await getEmployeeDetailRowForProfile(user.id, cid ?? undefined);
    return {
      userId: Number(user.id),
      email: user.email ?? '',
      firstName: user.first_name ?? '',
      middleName: user.middle_name ?? '',
      lastName: user.last_name ?? '',
      scopeCompanyId: cid,
      detail: {
        phoneNumber: detail?.phone_number ?? '',
        dateOfBirth: formatDobOut(detail?.dob ?? null),
        gender: detail?.gender ?? '',
        address: detail?.address ?? '',
        city: detail?.city ?? '',
        state: detail?.state ?? '',
        postalCode: detail?.postal_code ?? '',
        country: detail?.country ?? '',
        emergencyContactName: detail?.emergency_contact_name ?? '',
        emergencyContactPhone: detail?.emergency_conact_number ?? '',
      },
    };
  },

  async updateEmployeeProfileDetails(
    supabaseUserId: string,
    companyId: string | null | undefined,
    input: EmployeeProfileDetailsInput,
  ) {
    let user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      // Auto-create local user row from Supabase session (handles users who
      // registered before the fix or whose ensureEmployeeProfile call failed).
      const profile = await fetchVerifiedSupabaseProfile(supabaseUserId);
      const email = profile.email.trim().toLowerCase();
      
      const existingByEmail = await getLocalUserByEmail(email);
      if (existingByEmail) {
        user = await prismaClient.users.update({
          where: { id: existingByEmail.id },
          data: {
            supabase_auth_id: supabaseUserId,
            first_name: existingByEmail.first_name || input.firstName?.trim() || profile.firstName || null,
            last_name: existingByEmail.last_name || input.lastName?.trim() || profile.lastName || null,
          },
        });
      } else {
        user = await prismaClient.users.create({
          data: {
            supabase_auth_id: supabaseUserId,
            email,
            first_name: input.firstName?.trim() || profile.firstName || null,
            last_name: input.lastName?.trim() || profile.lastName || null,
            company_owner: false,
          },
        });
        await prismaClient.user_details.create({
          data: {
            user_id: user.id,
            company_id: null,
            systemrole: 'employee',
            profile_completed: false,
            status: 'active',
          },
        });
      }
    }
    const cid = companyId?.trim() || null;
    if (cid) {
      const ok = await prismaClient.user_company_memberships.findFirst({
        where: { user_id: user.id, company_id: cid, status: 'active' },
      });
      if (!ok) {
        throw new Error('Not a member of this company');
      }
    }

    const uData: Prisma.usersUpdateInput = {};
    if (input.firstName !== undefined) uData.first_name = input.firstName.trim() || null;
    if (input.middleName !== undefined) uData.middle_name = input.middleName.trim() || null;
    if (input.lastName !== undefined) uData.last_name = input.lastName.trim() || null;
    if (Object.keys(uData).length > 0) {
      await prismaClient.users.update({ where: { id: user.id }, data: uData });
    }

    const detailUpdate: Prisma.user_detailsUncheckedUpdateInput = {};
    if (input.phoneNumber !== undefined) {
      const n = normalizePhoneToE164(input.phoneNumber.trim()) ?? input.phoneNumber.trim();
      detailUpdate.phone_number = n || null;
    }
    if (input.gender !== undefined) detailUpdate.gender = input.gender.trim() || null;
    if (input.address !== undefined) detailUpdate.address = input.address.trim() || null;
    if (input.city !== undefined) detailUpdate.city = input.city.trim() || null;
    if (input.state !== undefined) detailUpdate.state = input.state.trim() || null;
    if (input.postalCode !== undefined) detailUpdate.postal_code = input.postalCode.trim() || null;
    if (input.country !== undefined) detailUpdate.country = input.country.trim() || null;
    if (input.emergencyContactName !== undefined) {
      detailUpdate.emergency_contact_name = input.emergencyContactName.trim() || null;
    }
    if (input.emergencyContactPhone !== undefined) {
      const e = input.emergencyContactPhone.trim();
      detailUpdate.emergency_conact_number = e ? normalizePhoneToE164(e) ?? e : null;
    }
    if (input.dateOfBirth !== undefined) {
      const raw = input.dateOfBirth?.trim();
      detailUpdate.dob = raw ? new Date(raw) : null;
    }

    let target = cid
      ? await prismaClient.user_details.findFirst({
          where: { user_id: user.id, company_id: cid },
          orderBy: { id: 'desc' },
        })
      : await prismaClient.user_details.findFirst({
          where: { user_id: user.id, company_id: null },
          orderBy: { id: 'desc' },
        });

    if (!target && cid) {
      await prismaClient.user_details.create({
        data: {
          user_id: user.id,
          company_id: cid,
          systemrole: 'employee',
          profile_completed: false,
          status: 'active',
          phone_number:
            detailUpdate.phone_number !== undefined
              ? (detailUpdate.phone_number as string | null)
              : null,
          gender: detailUpdate.gender !== undefined ? (detailUpdate.gender as string | null) : null,
          address: detailUpdate.address !== undefined ? (detailUpdate.address as string | null) : null,
          city: detailUpdate.city !== undefined ? (detailUpdate.city as string | null) : null,
          state: detailUpdate.state !== undefined ? (detailUpdate.state as string | null) : null,
          postal_code:
            detailUpdate.postal_code !== undefined ? (detailUpdate.postal_code as string | null) : null,
          country: detailUpdate.country !== undefined ? (detailUpdate.country as string | null) : null,
          emergency_contact_name:
            detailUpdate.emergency_contact_name !== undefined
              ? (detailUpdate.emergency_contact_name as string | null)
              : null,
          emergency_conact_number:
            detailUpdate.emergency_conact_number !== undefined
              ? (detailUpdate.emergency_conact_number as string | null)
              : null,
          dob: detailUpdate.dob !== undefined ? (detailUpdate.dob as Date | null) : null,
        },
      });
    } else if (target && Object.keys(detailUpdate).length > 0) {
      await prismaClient.user_details.update({
        where: { id: target.id },
        data: detailUpdate,
      });
    } else if (!cid && Object.keys(detailUpdate).length > 0) {
      await prismaClient.user_details.create({
        data: {
          user_id: user.id,
          company_id: null,
          systemrole: 'employee',
          profile_completed: false,
          status: 'active',
          phone_number:
            detailUpdate.phone_number !== undefined
              ? (detailUpdate.phone_number as string | null)
              : undefined,
          gender: detailUpdate.gender !== undefined ? (detailUpdate.gender as string | null) : undefined,
          address: detailUpdate.address !== undefined ? (detailUpdate.address as string | null) : undefined,
          city: detailUpdate.city !== undefined ? (detailUpdate.city as string | null) : undefined,
          state: detailUpdate.state !== undefined ? (detailUpdate.state as string | null) : undefined,
          postal_code:
            detailUpdate.postal_code !== undefined ? (detailUpdate.postal_code as string | null) : undefined,
          country: detailUpdate.country !== undefined ? (detailUpdate.country as string | null) : undefined,
          emergency_contact_name:
            detailUpdate.emergency_contact_name !== undefined
              ? (detailUpdate.emergency_contact_name as string | null)
              : undefined,
          emergency_conact_number:
            detailUpdate.emergency_conact_number !== undefined
              ? (detailUpdate.emergency_conact_number as string | null)
              : undefined,
          dob: detailUpdate.dob !== undefined ? (detailUpdate.dob as Date | null) : undefined,
        },
      });
    }

    return authService.getEmployeeProfileDetails(supabaseUserId, cid);
  },

  async getEmployeeFinancialDetails(supabaseUserId: string) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      throw new Error('Complete your profile in the app first.');
    }
    const bank = await prismaClient.users_bank_details.findFirst({
      where: { user_id: user.id },
      orderBy: { id: 'desc' },
    });
    const tax = await prismaClient.users_tax_information.findFirst({
      where: { user_id: user.id },
      orderBy: { id: 'desc' },
    });
    return {
      bank: {
        accountName: bank?.account_name ?? '',
        bsb: bank?.bsb ?? '',
        accountNumber: bank?.account_number ?? '',
        bankName: bank?.bank_name ?? '',
      },
      tax: {
        tfn: tax?.tfn ?? '',
        verified: Boolean(tax?.tfn?.trim()),
        verifiedDate: tax?.created_at ? tax.created_at.toISOString().slice(0, 10) : null,
      },
      superDetails: {
        fundName: tax?.fund_name ?? '',
        memberNumber: tax?.member_number ?? '',
        usi: tax?.usi ?? '',
        verified: Boolean(
          (tax?.fund_name?.trim() || '') ||
            (tax?.member_number?.trim() || '') ||
            (tax?.usi?.trim() || ''),
        ),
      },
    };
  },

  async updateEmployeeFinancialDetails(
    supabaseUserId: string,
    input: {
      bank?: {
        accountName?: string;
        bsb?: string;
        accountNumber?: string;
        bankName?: string;
      };
      tax?: { tfn?: string };
      superDetails?: { fundName?: string; memberNumber?: string; usi?: string };
    },
  ) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      throw new Error('User not found');
    }

    if (input.bank) {
      const existing = await prismaClient.users_bank_details.findFirst({
        where: { user_id: user.id },
        orderBy: { id: 'desc' },
      });
      const data = {
        account_name: input.bank.accountName?.trim() ?? null,
        bsb: input.bank.bsb?.trim() ?? null,
        account_number: input.bank.accountNumber?.trim() ?? null,
        bank_name: input.bank.bankName?.trim() ?? null,
      };
      if (existing) {
        await prismaClient.users_bank_details.update({
          where: { id: existing.id },
          data,
        });
      } else {
        await prismaClient.users_bank_details.create({
          data: {
            user_id: user.id,
            account_name: data.account_name,
            bsb: data.bsb,
            account_number: data.account_number,
            bank_name: data.bank_name,
          },
        });
      }
    }

    if (input.tax || input.superDetails) {
      const row = await prismaClient.users_tax_information.findFirst({
        where: { user_id: user.id },
        orderBy: { id: 'desc' },
      });
      const next = {
        tfn: row?.tfn ?? null,
        fund_name: row?.fund_name ?? null,
        member_number: row?.member_number ?? null,
        usi: row?.usi ?? null,
      };
      if (input.tax?.tfn !== undefined) {
        next.tfn = input.tax.tfn.trim() || null;
      }
      if (input.superDetails?.fundName !== undefined) {
        next.fund_name = input.superDetails.fundName.trim() || null;
      }
      if (input.superDetails?.memberNumber !== undefined) {
        next.member_number = input.superDetails.memberNumber.trim() || null;
      }
      if (input.superDetails?.usi !== undefined) {
        next.usi = input.superDetails.usi.replace(/\s/g, '').trim() || null;
      }
      if (row) {
        await prismaClient.users_tax_information.update({
          where: { id: row.id },
          data: next,
        });
      } else {
        await prismaClient.users_tax_information.create({
          data: {
            user_id: user.id,
            tfn: next.tfn,
            fund_name: next.fund_name,
            member_number: next.member_number,
            usi: next.usi,
          },
        });
      }
    }

    return authService.getEmployeeFinancialDetails(supabaseUserId);
  },

  async acceptCompanyInvitation(supabaseUserId: string, invitationId: bigint, supabaseEmail?: string | null) {
    let user = await getLocalUserBySupabaseId(supabaseUserId);

    // No local profile yet — look up the invitation by Supabase email and auto-create a minimal user row.
    // This allows workers to accept an invite before completing their full profile.
    if (!user) {
      const fallbackEmail = (supabaseEmail ?? '').trim().toLowerCase();
      if (!fallbackEmail) {
        throw new Error('Complete your profile in the app before accepting an invitation.');
      }

      // Find the invitation first so we can use the invitee names
      const invForCreate = await prismaClient.invitations.findFirst({
        where: {
          id: invitationId,
          email: { equals: fallbackEmail, mode: 'insensitive' },
          status: 'pending_employee_join',
        },
      });
      if (!invForCreate?.company_id) {
        throw new Error('Invitation not found or already used');
      }

      // Check for an existing users row by email (may have been pre-created without supabase_auth_id)
      const existingByEmail = await getLocalUserByEmail(fallbackEmail);
      if (existingByEmail) {
        user = await prismaClient.users.update({
          where: { id: existingByEmail.id },
          data: { supabase_auth_id: supabaseUserId },
        });
      } else {
        user = await prismaClient.users.create({
          data: {
            supabase_auth_id: supabaseUserId,
            email: fallbackEmail,
            first_name: invForCreate.invitee_first_name || null,
            last_name: invForCreate.invitee_last_name || null,
            company_owner: false,
          },
        });
      }
    }

    const email = (user.email ?? '').trim().toLowerCase();

    const inv = await prismaClient.invitations.findFirst({
      where: {
        id: invitationId,
        email: { equals: email, mode: 'insensitive' },
        status: 'pending_employee_join',
      },
    });

    if (!inv?.company_id) {
      throw new Error('Invitation not found or already used');
    }

    const existing = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: user.id, company_id: inv.company_id, status: 'active' },
    });
    if (existing) {
      throw new Error('You are already a member of this company');
    }

    const companyId = inv.company_id as string;
    const systemrole = normalizeInviteSystemRole(inv.invited_systemrole);

    await prismaClient.$transaction(async (tx) => {
      const existingDetail = await tx.user_details.findFirst({
        where: { user_id: user.id, company_id: companyId },
        orderBy: { id: 'desc' }
      });
      if (existingDetail) {
        await tx.user_details.update({
          where: { id: existingDetail.id },
          data: {
            systemrole,
            job_type: inv.designation_id,
            status: 'active',
          }
        });
      } else {
        await tx.user_details.create({
          data: {
            user_id: user.id,
            company_id: companyId,
            systemrole,
            job_type: inv.designation_id,
            phone_number: inv.phone?.trim() ? inv.phone.trim() : undefined,
            profile_completed: false,
            status: 'active',
          },
        });
      }

      const existingMembership = await tx.user_company_memberships.findFirst({
        where: { user_id: user.id, company_id: companyId },
        orderBy: { id: 'desc' }
      });
      if (existingMembership) {
        await tx.user_company_memberships.update({
          where: { id: existingMembership.id },
          data: { status: 'active', ended_at: null }
        });
      } else {
        await tx.user_company_memberships.create({
          data: { user_id: user.id, company_id: companyId, status: 'active' },
        });
      }

      if (systemrole === 'admin') {
        const existingAdmin = await tx.company_admin.findFirst({
          where: { company_id: companyId, user_id: user.id },
        });
        if (existingAdmin) {
          await tx.company_admin.update({
            where: { id: existingAdmin.id },
            data: { is_deleted: false, deleted_at: null },
          });
        } else {
          await tx.company_admin.create({
            data: { company_id: companyId, user_id: user.id, is_deleted: false },
          });
        }
      }

      // Auto-assign the department chosen at invite time (if it still exists).
      // Workers invited without a department land in the admin's unassigned queue.
      const intendedGroupId = (inv as { intended_group_id?: string | null }).intended_group_id;
      if (intendedGroupId) {
        const group = await tx.groups.findFirst({
          where: { id: intendedGroupId, company_id: companyId },
          select: { id: true },
        });
        if (group) {
          const existingUserGroup = await tx.user_group.findFirst({
            where: { user_id: user.id, group_id: group.id },
            select: { id: true },
          });
          if (!existingUserGroup) {
            await tx.user_group.create({
              data: {
                user_id: user.id,
                group_id: group.id,
                role: 'employee',
                is_primary: true,
              },
            });
          }
        }
      }

      await tx.invitations.update({
        where: { id: inv.id },
        data: { status: 'accepted_employee_join' },
      });

      await tx.worker_platform_profiles.upsert({
        where: { user_id: user.id },
        create: {
          user_id: user.id,
          visible_to_employers: false,
        },
        update: {
          visible_to_employers: false,
          updated_at: new Date(),
        },
      });
    });

    return { ok: true as const };
  },

  /** Company admins: search the platform worker pool (opt-in profiles). */
  async searchEmployerWorkerPool(
    actorEmail: string,
    companyId: string,
    params: { take?: number; skip?: number; q?: string },
  ) {
    await assertCompanyAdmin(actorEmail, companyId);
    return listWorkerPoolForEmployer({
      take: Math.min(params.take ?? 50, 100),
      skip: Math.max(params.skip ?? 0, 0),
      q: params.q?.trim() || null,
      excludeCompanyId: companyId,
    });
  },

  async recordMobileSignIn(
    supabaseUserId: string,
    input: { lat?: number | null; lng?: number | null; accuracyMeters?: number | null },
  ) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    await prismaClient.mobile_sign_in_events.create({
      data: {
        supabase_auth_id: supabaseUserId,
        user_id: user?.id ?? null,
        lat: input.lat != null && typeof input.lat === 'number' ? input.lat : null,
        lng: input.lng != null && typeof input.lng === 'number' ? input.lng : null,
        accuracy_meters:
          input.accuracyMeters != null && typeof input.accuracyMeters === 'number'
            ? input.accuracyMeters
            : null,
      },
    });
    return { ok: true as const };
  },

  async mobileAttendanceCheckIn(
    supabaseUserId: string,
    input: { companyId: string; rosterId?: string | null; lat: number; lng: number },
  ) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      throw new Error('Complete your profile before checking in.');
    }
    const companyId = input.companyId.trim();
    if (!companyId) {
      throw new Error('companyId is required');
    }
    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: user.id, company_id: companyId, status: 'active' },
    });
    if (!membership) {
      throw new Error('Not a member of this company');
    }

    const rosterId = input.rosterId?.trim() || null;
    const assignment = await prismaClient.user_roster.findFirst({
      where: {
        user_id: user.id,
        ...(rosterId ? { roster_id: rosterId } : {}),
        roster_templates: { company_id: companyId },
      },
      include: { roster_templates: true },
      orderBy: { id: 'desc' },
    });

    const rt = assignment?.roster_templates;
    if (!rt) {
      throw new Error('No roster assignment found for this company');
    }

    const fence = parseRosterLocationJson(rt.location_json);
    if (fence) {
      const dist = haversineDistanceMeters(input.lat, input.lng, fence.centerLat, fence.centerLng);
      if (dist > fence.radiusMeters) {
        const err = new Error(
          `You are outside the allowed check-in area (about ${Math.round(dist)}m from site; limit ${Math.round(fence.radiusMeters)}m).`,
        );
        (err as Error & { code?: string }).code = 'OUTSIDE_GEOFENCE';
        throw err;
      }
    }

    const latestActive = await prismaClient.user_attendance.findFirst({
      where: {
        user_id: user.id,
        check_in_time: { not: null },
        check_out_time: null,
      },
      orderBy: { id: 'desc' },
    });

    if (latestActive) {
      throw new Error('You are already checked in. Please check out first.');
    }

    const row = await prismaClient.user_attendance.create({
      data: {
        user_id: user.id,
        roster_id: rt.id,
        check_in_time: new Date(),
        check_in_lat: input.lat,
        check_in_lng: input.lng,
        check_in_status: fence ? 'inside_geofence' : 'no_geofence',
      },
    });

    return {
      ok: true as const,
      attendanceId: Number(row.id),
      rosterId: rt.id,
      geofenceEnforced: Boolean(fence),
    };
  },

  async mobileAttendanceCheckOut(
    supabaseUserId: string,
    input: { companyId: string; rosterId?: string | null; lat: number; lng: number },
  ) {
    const user = await getLocalUserBySupabaseId(supabaseUserId);
    if (!user) {
      throw new Error('Complete your profile before checking out.');
    }
    const companyId = input.companyId.trim();
    if (!companyId) {
      throw new Error('companyId is required');
    }
    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: user.id, company_id: companyId, status: 'active' },
    });
    if (!membership) {
      throw new Error('Not a member of this company');
    }

    const rosterId = input.rosterId?.trim() || null;
    const assignment = await prismaClient.user_roster.findFirst({
      where: {
        user_id: user.id,
        ...(rosterId ? { roster_id: rosterId } : {}),
        roster_templates: { company_id: companyId },
      },
      include: { roster_templates: true },
      orderBy: { id: 'desc' },
    });

    const rt = assignment?.roster_templates;
    if (!rt) {
      throw new Error('No roster assignment found for this company');
    }

    // Find ANY open check-in record for this user+company
    // Don't restrict to rt.id — the user may check out without sending rosterId
    const open = await prismaClient.user_attendance.findFirst({
      where: {
        user_id: user.id,
        check_in_time: { not: null },
        check_out_time: null,
        roster_templates: { company_id: companyId },
      },
      orderBy: { id: 'desc' },
      include: { roster_templates: true },
    });

    if (!open) {
      throw new Error('No active check-in found');
    }

    // Use the actual roster from the open record for geofence check
    const openRt = open.roster_templates;
    const fence = openRt ? parseRosterLocationJson(openRt.location_json) : null;
    if (fence) {
      const dist = haversineDistanceMeters(input.lat, input.lng, fence.centerLat, fence.centerLng);
      if (dist > fence.radiusMeters) {
        const err = new Error(
          `You are outside the allowed check-out area (about ${Math.round(dist)}m from site; limit ${Math.round(fence.radiusMeters)}m).`,
        );
        (err as Error & { code?: string }).code = 'OUTSIDE_GEOFENCE';
        throw err;
      }
    }

    await prismaClient.user_attendance.update({
      where: { id: open.id },
      data: {
        check_out_time: new Date(),
        check_out_lat: input.lat,
        check_out_lng: input.lng,
        check_out_status: fence ? 'inside_geofence' : 'no_geofence',
      },
    });

    return { ok: true as const, attendanceId: Number(open.id), rosterId: rt.id };
  },
};

async function resolveCompanyAdminProfileScope(supabaseUserId: string) {
  const user = await getLocalUserBySupabaseId(supabaseUserId);
  if (!user) {
    throw new Error('User not found');
  }

  let userDetails = await prismaClient.user_details.findFirst({
    where: { user_id: user.id },
    orderBy: { id: 'desc' },
  });

  if (!userDetails) {
    const adminOnly = await prismaClient.company_admin.findFirst({
      where: { user_id: user.id, NOT: { is_deleted: true } },
      orderBy: { id: 'desc' },
    });
    if (!adminOnly?.company_id) {
      throw new Error('No company profile linked to this account');
    }
    userDetails = await prismaClient.user_details.findFirst({
      where: { user_id: user.id, company_id: adminOnly.company_id },
      orderBy: { id: 'desc' },
    });
    if (!userDetails) {
      throw new Error('Company profile details not found');
    }
  }

  const role = String(userDetails.systemrole ?? '');
  const companyAdminLink = await prismaClient.company_admin.findFirst({
    where: { user_id: user.id, NOT: { is_deleted: true } },
    orderBy: { id: 'desc' },
    select: { company_id: true },
  });

  let companyId = userDetails.company_id;
  if (role === 'admin' && companyAdminLink?.company_id) {
    companyId = companyAdminLink.company_id;
  }

  if (!companyId) {
    throw new Error('Company setup is incomplete');
  }

  if (role !== 'admin') {
    throw new Error('Only company admins can manage organisation profile');
  }

  const detailForCompany = await prismaClient.user_details.findFirst({
    where: { user_id: user.id, company_id: companyId },
    orderBy: { id: 'desc' },
  });

  if (!detailForCompany) {
    throw new Error('Company profile details not found');
  }

  return { user, companyId, userDetail: detailForCompany };
}
