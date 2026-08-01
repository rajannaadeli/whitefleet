import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { resolveCompanyDashboardGate, invalidateGateCache } from './company-dashboard-gate.service';
import { authService } from './auth.service';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor, resolveCompanyAdmin, resolveCompanyActorOrSupervisor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';
import * as wallet from '../wallet/wallet.service';


function getEmailFromSession(req: Request): string | null {
  const email = req.supabaseAuth?.email;
  if (typeof email === 'string' && email) {
    return email.toLowerCase();
  }
  return null;
}

const router = Router();

/** Prisma-backed gate for the company dashboard. */
router.get('/company-dashboard-gate', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  const email = req.supabaseAuth?.email ?? '';
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : undefined;
  try {
    const state = await resolveCompanyDashboardGate(uid, email, companyId);
    return res.status(200).json(state);
  } catch (e) {
    console.error('company-dashboard-gate', e);
    return res.status(500).json({ error: 'Gate evaluation failed' });
  }
});

/** Global WhiteFleet employee: create/update app user + phone (E.164). */
router.post('/employee-profile', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as {
    phone?: string;
    firstName?: string;
    lastName?: string;
    headline?: string;
    skills?: string[];
    availabilityNote?: string;
    inviteToken?: string;
  };
  try {
    const data = await authService.ensureEmployeeProfile(uid, {
      phone: body.phone,
      firstName: body.firstName,
      lastName: body.lastName,
      headline: body.headline,
      skills: Array.isArray(body.skills) ? body.skills : undefined,
      availabilityNote: body.availabilityNote,
      inviteToken: body.inviteToken,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Profile save failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.get('/employee-work-context', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  try {
    const data = await authService.getEmployeeWorkContext(uid, req.supabaseAuth?.email);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load work context';
    return res.status(500).json({ success: false, error: message });
  }
});

/** Employee personal + address fields (company scope or global). */
router.get('/employee-profile-details', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : undefined;
  try {
    const data = await authService.getEmployeeProfileDetails(uid, companyId ?? null);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load profile';
    return res.status(400).json({ success: false, error: message });
  }
});

router.patch('/employee-profile-details', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as {
    companyId?: string | null;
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
  try {
    const data = await authService.updateEmployeeProfileDetails(uid, body.companyId ?? null, {
      firstName: body.firstName,
      middleName: body.middleName,
      lastName: body.lastName,
      phoneNumber: body.phoneNumber,
      dateOfBirth: body.dateOfBirth,
      gender: body.gender,
      address: body.address,
      city: body.city,
      state: body.state,
      postalCode: body.postalCode,
      country: body.country,
      emergencyContactName: body.emergencyContactName,
      emergencyContactPhone: body.emergencyContactPhone,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Profile update failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.get('/employee-financial-details', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  try {
    const data = await authService.getEmployeeFinancialDetails(uid);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load financial details';
    return res.status(400).json({ success: false, error: message });
  }
});

router.patch('/employee-financial-details', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as {
    bank?: {
      accountName?: string;
      bsb?: string;
      accountNumber?: string;
      bankName?: string;
    };
    tax?: { tfn?: string };
    superDetails?: { fundName?: string; memberNumber?: string; usi?: string };
  };
  try {
    const data = await authService.updateEmployeeFinancialDetails(uid, {
      bank: body.bank,
      tax: body.tax,
      superDetails: body.superDetails,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Financial update failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.post('/accept-company-invitation', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as { invitationId?: number | string };
  const raw = body.invitationId;
  if (raw === undefined || raw === null || raw === '') {
    return res.status(400).json({ success: false, error: 'invitationId is required' });
  }
  const invitationId = BigInt(typeof raw === 'string' ? raw : String(raw));
  try {
    const data = await authService.acceptCompanyInvitation(uid, invitationId, req.supabaseAuth?.email);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Accept failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.post('/registration-lead', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const body = req.body as { phoneNumber?: string };

  try {
    const data = await authService.upsertRegistrationLeadForSupabaseUser(uid, body.phoneNumber);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lead save failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.get('/company-profile', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  try {
    const data = await authService.getCompanyProfile(uid);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load company profile';
    const lower = message.toLowerCase();
    const status =
      lower.includes('only company admins') || lower.includes('forbidden') ? 403 : 400;
    return res.status(status).json({ success: false, error: message });
  }
});

router.patch('/company-profile', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const body = req.body as {
    company?: { name?: string; abn?: string; suburb?: string; logo?: string | null; businessType?: string | null };
    contact?: {
      phone?: string | null;
      address?: string | null;
      city?: string | null;
      state?: string | null;
      postalCode?: string | null;
      country?: string | null;
    };
    documentsSettings?: {
      invoice?: {
        prefix?: string;
        nextNumber?: number;
        paymentTermsDays?: number;
        taxLabel?: string;
        footerNote?: string;
      };
      header?: {
        tagline?: string;
        additionalLine?: string;
        showLogoOnDocuments?: boolean;
      };
      policies?: {
        handbook?: string;
        safety?: string;
        leaveAndConduct?: string;
      };
      globalEmployeeDocuments?: {
        requiredDocuments?: string;
        onboardingPack?: string;
        notes?: string;
        showOnEmployeeProfiles?: boolean;
      };
    };
  };

  if (!body.company?.name || !body.company?.abn || !body.company?.suburb) {
    return res.status(400).json({
      success: false,
      error: 'company.name, company.abn, and company.suburb are required',
    });
  }

  try {
    const data = await authService.updateCompanyProfile(uid, {
      company: {
        name: body.company.name,
        abn: body.company.abn,
        suburb: body.company.suburb,
        logo: body.company.logo,
        businessType: body.company.businessType,
      },
      contact: {
        phone: body.contact?.phone,
        address: body.contact?.address,
        city: body.contact?.city,
        state: body.contact?.state,
        postalCode: body.contact?.postalCode,
        country: body.contact?.country,
      },
      documentsSettings: body.documentsSettings,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update company profile';
    const lower = message.toLowerCase();
    const status =
      lower.includes('only company admins') || lower.includes('forbidden') ? 403 : 400;
    return res.status(status).json({ success: false, error: message });
  }
});

router.post('/register-company', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const body = req.body as {
    company?: { name?: string; abn?: string; suburb?: string };
    admin?: {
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
    consents?: { privacyPolicy?: boolean; termsAndConditions?: boolean };
  };

  if (!body.company?.name || !body.company?.abn || !body.company?.suburb) {
    return res.status(400).json({ success: false, error: 'Missing required company fields' });
  }
  if (!body.consents?.privacyPolicy || !body.consents?.termsAndConditions) {
    return res.status(400).json({ success: false, error: 'Required consents are missing' });
  }

  try {
    const data = await authService.registerCompanyFromSupabaseSession({
      supabaseUserId: uid,
      company: {
        name: body.company.name,
        abn: body.company.abn,
        suburb: body.company.suburb,
      },
      adminExtra: {
        middleName: body.admin?.middleName,
        phoneNumber: body.admin?.phoneNumber,
        address: body.admin?.address,
        city: body.admin?.city,
        state: body.admin?.state,
        postalCode: body.admin?.postalCode,
        country: body.admin?.country,
      },
      additionalAdmins: body.additionalAdmins ?? [],
      consents: body.consents,
    });
    // Bust the gate cache so the next check reflects the new company state
    invalidateGateCache(uid);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    console.error('[register-company] Error:', error);
    const message = error instanceof Error ? error.message : 'Company registration failed';
    return res.status(400).json({ success: false, error: message });
  }


});

/** Company admins: search WhiteFleet users who opted into the worker pool (not already on this company). */
router.get('/employer-worker-pool', requireSupabaseAuth, async (req: Request, res: Response) => {
  const actorEmail = getEmailFromSession(req);
  if (!actorEmail) {
    return res.status(400).json({ error: 'Could not read email from auth session' });
  }
  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : '';
  if (!companyId) {
    return res.status(400).json({ error: 'companyId is required' });
  }
  const take = Math.min(Number(req.query.take) || 50, 100);
  const skip = Math.max(Number(req.query.skip) || 0, 0);
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  try {
    const result = await authService.searchEmployerWorkerPool(actorEmail, companyId, { take, skip, q });
    return res.status(200).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Worker pool search failed';
    const lower = message.toLowerCase();
    const status =
      lower.includes('only company admins') || lower.includes('forbidden') ? 403 : 400;
    return res.status(status).json({ error: message });
  }
});

/** Mobile: record sign-in time + optional GPS (works before Prisma user row exists; links user_id when present). */
router.post('/mobile-sign-in-location', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as { lat?: number | null; lng?: number | null; accuracyMeters?: number | null };
  try {
    await authService.recordMobileSignIn(uid, body);
    return res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record sign-in';
    return res.status(400).json({ success: false, error: message });
  }
});

/**
 * GET /attendance-status?companyId=
 *
 * Returns:
 *  - Today's clock-in record (if any) for this user + company
 *  - All roster templates assigned to this user for this company
 *
 * Used by mobile clock pages to:
 *  1. Show current clock-in status immediately on mount
 *  2. Populate the roster dropdown with only rosters the user is assigned to
 */
router.get('/attendance-status', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : null;
  if (!companyId) return res.status(400).json({ success: false, error: 'companyId is required' });

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'User not found' });

    const activeRecord = await prismaClient.user_attendance.findFirst({
      where: {
        user_id: user.id,
        check_in_time: { not: null },
        check_out_time: null,
        roster_templates: { company_id: companyId },
      },
      orderBy: { id: 'desc' },
      select: {
        id: true,
        check_in_time: true,
        check_out_time: true,
        roster_id: true,
        roster_templates: { select: { id: true, name: true } },
      },
    });

    const { start, end } = (() => {
      const s = new Date(); s.setHours(0, 0, 0, 0);
      const e = new Date(); e.setHours(23, 59, 59, 999);
      return { start: s, end: e };
    })();

    const todayClosedRecord = await prismaClient.user_attendance.findFirst({
      where: {
        user_id: user.id,
        check_out_time: { gte: start, lte: end },
        roster_templates: { company_id: companyId },
      },
      orderBy: { check_out_time: 'desc' },
      select: {
        id: true,
        check_in_time: true,
        check_out_time: true,
        roster_id: true,
        roster_templates: { select: { id: true, name: true } },
      },
    });

    // User's roster assignments for this company
    const assignments = await prismaClient.user_roster.findMany({
      where: {
        user_id: user.id,
        roster_templates: { company_id: companyId },
      },
      include: {
        roster_templates: {
          select: { id: true, name: true, location_type: true },
        },
      },
    });

    const rosters = assignments
      .filter((a) => a.roster_templates)
      .map((a) => ({
        id: a.roster_templates!.id,
        name: a.roster_templates!.name,
        hasGeofence: a.roster_templates!.location_type === 'geo',
      }));

    const displayRecord = activeRecord || todayClosedRecord;

    return res.status(200).json({
      success: true,
      data: {
        rosters,
        hasRosterAssignment: rosters.length > 0,
        isClockedIn:  !!activeRecord,
        isClockedOut: !activeRecord && !!todayClosedRecord,
        checkInTime:  displayRecord?.check_in_time?.toISOString()  ?? null,
        checkOutTime: displayRecord?.check_out_time?.toISOString() ?? null,
        rosterId:     displayRecord?.roster_id ?? null,
        rosterName:   displayRecord?.roster_templates?.name ?? null,
        attendanceId: displayRecord ? Number(displayRecord.id) : null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load attendance status';
    return res.status(400).json({ success: false, error: message });
  }
});

// ─── Phase 3: Worker Wallet & Compliance Endpoints ────────────────────────────

/**
 * GET /my-documents?companyId=
 *
 * Returns the worker's own required documents + submission status.
 * Documents are determined by the roles assigned to this worker within the company.
 * Each result includes:
 *   - document library metadata (name, front/back, expiry required, auto_approve)
 *   - the worker's submission (status, uploaded images, expiry date) or null if missing
 */
router.get('/my-documents', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : null;

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'Complete your profile first' });

    // ── Collect assigned role IDs via two mechanisms ────────────────────────
    // 1. Explicit user_role assignments (via "Designations & Departments" tab)
    // 2. user_details.job_type — the designation set via Access tab "Change Role"
    // Both point to the same `roles` table, so we union them.

    const [userRoles, userDetail] = await Promise.all([
      prismaClient.user_role.findMany({
        where: { user_id: user.id },
        include: {
          roles: {
            include: { roles_details: true },
            ...(companyId ? { where: { company_id: companyId } } : {}),
          },
        },
      }),
      prismaClient.user_details.findFirst({
        where: { user_id: user.id },
        select: { job_type: true },
      }),
    ]);

    // Collect required document IDs from role requirements
    const docIdSet = new Set<bigint>();
    const roleDocMap: Record<string, string> = {};

    // From explicit user_role assignments
    for (const ur of userRoles) {
      if (!ur.roles) continue;
      for (const rd of ur.roles.roles_details) {
        if (rd.ref_table === 'document_library' && rd.ref_id != null) {
          docIdSet.add(rd.ref_id);
          roleDocMap[String(rd.ref_id)] = ur.roles.name ?? 'Unknown role';
        }
      }
    }

    // From user_details.job_type (designation set by admin in Access tab)
    if (userDetail?.job_type) {
      const designationRole = await prismaClient.roles.findFirst({
        where: {
          id: userDetail.job_type,
          ...(companyId ? { company_id: companyId } : {}),
        },
        include: { roles_details: true },
      });
      if (designationRole) {
        for (const rd of designationRole.roles_details) {
          if (rd.ref_table === 'document_library' && rd.ref_id != null) {
            docIdSet.add(rd.ref_id);
            // Don't overwrite if already set by an explicit user_role
            if (!roleDocMap[String(rd.ref_id)]) {
              roleDocMap[String(rd.ref_id)] = designationRole.name ?? 'Unknown role';
            }
          }
        }
      }
    }


    const docIds = Array.from(docIdSet);

    // Fetch document library entries
    const docs = docIds.length > 0
      ? await prismaClient.document_library.findMany({ where: { id: { in: docIds } } })
      : [];

    // Fetch worker's submissions
    const submissions = docIds.length > 0
      ? await prismaClient.user_documents.findMany({
          where: { user_id: user.id, document_library_id: { in: docIds } },
          orderBy: { created_at: 'desc' },
        })
      : [];

    const submissionMap = new Map<string, typeof submissions[number]>();
    for (const s of submissions) {
      const key = String(s.document_library_id);
      if (!submissionMap.has(key)) submissionMap.set(key, s);
    }

    // Compute status for each document
    const now = new Date();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    // Wallet bridge: which required types the worker can satisfy from their
    // Wallet (by canonical id), and which are already shared with this company.
    const canonicalIds = Array.from(new Set(docs.map((d) => d.source_global_document_id ?? d.id)));
    const walletMatches = await wallet.getWalletMatchInfoForWorker(user.id, companyId ?? '', canonicalIds);

    // Which required types are canonical/wallet-eligible (worker satisfies via the
    // wallet) vs custom company docs (worker uploads directly). Drives the UI path.
    const eligibleRows = canonicalIds.length > 0
      ? await prismaClient.document_library.findMany({
          where: { id: { in: canonicalIds }, global: true, wallet_eligible: true },
          select: { id: true },
        })
      : [];
    const walletEligibleIds = new Set(eligibleRows.map((r) => String(r.id)));

    const data = docs.map((doc) => {
      const sub = submissionMap.get(String(doc.id));
      let displayStatus: string = 'missing';
      if (sub) {
        if (sub.status === 'approved') {
          if (sub.expiry_date && new Date(sub.expiry_date).getTime() < now.getTime()) {
            displayStatus = 'expired';
          } else if (
            sub.expiry_date &&
            new Date(sub.expiry_date).getTime() - now.getTime() < thirtyDaysMs
          ) {
            displayStatus = 'expiring';
          } else {
            displayStatus = 'approved';
          }
        } else if (sub.status === 'rejected') {
          displayStatus = 'rejected';
        } else {
          displayStatus = 'pending';
        }
      }

      return {
        documentLibraryId: String(doc.id),
        name: doc.name ?? 'Document',
        details: doc.details ?? '',
        type: doc.type ?? '',
        requiredByRole: roleDocMap[String(doc.id)] ?? '',
        expiryRequired: doc.expiry_required ?? false,
        required: doc.required ?? true,
        frontside: doc.frontside ?? false,
        backside: doc.backside ?? false,
        autoApprove: false,
        displayStatus,
        submission: sub
          ? {
              id: String(sub.id),
              status: sub.status ?? 'pending',
              uploadedAt: sub.uploaded_at?.toISOString() ?? sub.created_at?.toISOString() ?? null,
              expiryDate: sub.expiry_date?.toISOString() ?? null,
              frontImage: sub.front_image ?? null,
              backImage: sub.back_image ?? null,
              filePath: sub.file_path ?? null,
              images: sub.images ?? [],
            }
          : null,
        // Wallet bridge: { candidate, shared } — lets the worker satisfy this
        // requirement by sharing an owned Wallet doc instead of re-uploading.
        walletMatch: walletMatches.get(String(doc.source_global_document_id ?? doc.id)) ?? null,
        // true → canonical type handled via the wallet; false → custom, upload directly.
        walletEligible: walletEligibleIds.has(String(doc.source_global_document_id ?? doc.id)),
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load documents';
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * POST /my-documents/upload
 *
 * Worker uploads a document (base64 encoded).
 * Body: {
 *   documentLibraryId: string (bigint as string),
 *   base64Data: string,
 *   mimeType: string,
 *   fileName: string,
 *   side: 'front' | 'back' | 'file',
 *   expiryDate?: string (ISO date),
 * }
 *
 * If the document_library has auto_approve = true, the status is set to 'approved'.
 * Otherwise it is set to 'pending' for admin review.
 */
router.post('/my-documents/upload', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'Complete your profile first' });

    const body = req.body as {
      documentLibraryId?: string;
      base64Data?: string;
      mimeType?: string;
      fileName?: string;
      side?: string;
      expiryDate?: string;
    };

    const docLibId = BigInt(String(body.documentLibraryId ?? '0'));
    if (!docLibId) return res.status(400).json({ success: false, error: 'documentLibraryId is required' });

    const base64Data = String(body.base64Data ?? '').trim();
    if (!base64Data) return res.status(400).json({ success: false, error: 'No file data provided' });

    const mimeType = String(body.mimeType ?? 'application/octet-stream');
    const fileName = String(body.fileName ?? 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
    const side = body.side === 'front' || body.side === 'back' ? body.side : 'file';

    // Upload to Supabase Storage
    const raw = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(raw, 'base64');
    const ext = mimeType.includes('png')
      ? 'png'
      : mimeType.includes('jpg') || mimeType.includes('jpeg')
        ? 'jpg'
        : mimeType.includes('pdf')
          ? 'pdf'
          : mimeType.includes('webp')
            ? 'webp'
            : 'bin';
    const objectPath = `user/${user.id}/doc-${docLibId}/${Date.now()}_${side}_${fileName}.${ext}`;

    // Lazy import supabaseAdmin (only in resource-center normally)
    const { supabaseAdmin } = await import('../../supabase/admin.js');
    const BUCKET = 'worker-documents';

    // Ensure the bucket exists (create if missing — happens on first ever upload)
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    const bucketExists = buckets?.some((b) => b.name === BUCKET);
    if (!bucketExists) {
      await supabaseAdmin.storage.createBucket(BUCKET, {
        public: true,
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        fileSizeLimit: 10 * 1024 * 1024, // 10 MB
      });
    }

    // Upload to Supabase Storage
    let { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(objectPath, buffer, { contentType: mimeType, upsert: true });

    // If still failing (e.g. RLS or network), surface the real error instead of silently using base64
    if (uploadError) {
      console.error('[upload] Supabase storage error:', uploadError.message);
      throw new Error(`File storage failed: ${uploadError.message}. Please check Supabase storage configuration.`);
    }

    const { data: urlData } = supabaseAdmin.storage
      .from(BUCKET)
      .getPublicUrl(uploadData!.path);
    const fileUrl = urlData.publicUrl;

    // Status defaults to 'pending' (requires admin review)
    // auto_approve field pending DB migration — always use 'pending' for now
    const docStatus = 'pending';

    // Find or create user_documents record
    const existing = await prismaClient.user_documents.findFirst({
      where: { user_id: user.id, document_library_id: docLibId },
      orderBy: { created_at: 'desc' },
    });

    const updateData: Record<string, unknown> = {
      status: docStatus,
      uploaded_at: new Date(),
      updated_at: new Date(),
    };

    if (side === 'front') updateData.front_image = fileUrl;
    else if (side === 'back') updateData.back_image = fileUrl;
    else updateData.file_path = fileUrl;

    if (body.expiryDate) {
      updateData.expiry_date = new Date(body.expiryDate);
    }

    let recordId: bigint;
    if (existing) {
      await prismaClient.user_documents.update({
        where: { id: existing.id },
        data: updateData,
      });
      recordId = existing.id;
    } else {
      const newRow = await prismaClient.user_documents.create({
        data: {
          user_id: user.id,
          document_library_id: docLibId,
          ...updateData,
        } as any,
      });
      recordId = newRow.id;
    }

    return res.status(200).json({
      success: true,
      data: {
        documentId: String(recordId),
        url: fileUrl,
        status: docStatus,
        storageFallback: !!uploadError,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Upload failed';
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * GET /my-compliance?companyId=
 *
 * Returns aggregated compliance stats for the worker at a specific company.
 * Response: {
 *   compliancePercent: number (0-100),
 *   documents: { total, submitted, approved, pending, rejected, missing, expired, expiring },
 *   training:  { total, completed, inProgress, notStarted },
 *   missingDocuments: [...names],
 *   expiringDocuments: [...names with dates],
 * }
 */
router.get('/my-compliance', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : null;
  if (!companyId) return res.status(400).json({ success: false, error: 'companyId is required' });

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'Complete your profile first' });

    // ─── Documents ──────────────────────────────────────────────────────
    const [userRoles, userDetail] = await Promise.all([
      prismaClient.user_role.findMany({
        where: { user_id: user.id },
        include: {
          roles: {
            where: { company_id: companyId },
            include: { roles_details: true },
          },
        },
      }),
      prismaClient.user_details.findFirst({
        where: { user_id: user.id },
        select: { job_type: true },
      }),
    ]);

    const docIdSet = new Set<bigint>();
    const trainingIdSet = new Set<bigint>();
    
    for (const ur of userRoles) {
      if (!ur.roles) continue;
      for (const rd of ur.roles.roles_details) {
        if (rd.ref_table === 'document_library' && rd.ref_id != null) docIdSet.add(rd.ref_id);
        if (rd.ref_table === 'training_library' && rd.ref_id != null) trainingIdSet.add(rd.ref_id);
      }
    }

    if (userDetail?.job_type) {
      const designationRole = await prismaClient.roles.findFirst({
        where: {
          id: userDetail.job_type,
          company_id: companyId,
        },
        include: { roles_details: true },
      });
      if (designationRole) {
        for (const rd of designationRole.roles_details) {
          if (rd.ref_table === 'document_library' && rd.ref_id != null) docIdSet.add(rd.ref_id);
          if (rd.ref_table === 'training_library' && rd.ref_id != null) trainingIdSet.add(rd.ref_id);
        }
      }
    }

    const docIds = Array.from(docIdSet);
    const trainingIds = Array.from(trainingIdSet);

    // Fetch doc library entries for names
    const docLibs = docIds.length > 0
      ? await prismaClient.document_library.findMany({ where: { id: { in: docIds } } })
      : [];
    const docLibMap = new Map(docLibs.map((d) => [String(d.id), d]));

    // Fetch submissions
    const submissions = docIds.length > 0
      ? await prismaClient.user_documents.findMany({
          where: { user_id: user.id, document_library_id: { in: docIds } },
          orderBy: { created_at: 'desc' },
        })
      : [];
    const subMap = new Map<string, typeof submissions[number]>();
    for (const s of submissions) {
      const k = String(s.document_library_id);
      if (!subMap.has(k)) subMap.set(k, s);
    }

    const now = new Date();
    const thirtyDays = 30 * 24 * 60 * 60 * 1000;
    let docSubmitted = 0, docApproved = 0, docPending = 0, docRejected = 0, docMissing = 0, docExpired = 0, docExpiring = 0;
    const missingDocs: string[] = [];
    const expiringDocs: { name: string; expiryDate: string }[] = [];

    for (const docId of docIds) {
      const sub = subMap.get(String(docId));
      const lib = docLibMap.get(String(docId));
      const name = lib?.name ?? 'Document';

      if (!sub) {
        docMissing++;
        missingDocs.push(name);
      } else {
        docSubmitted++;
        if (sub.status === 'approved') {
          if (sub.expiry_date && new Date(sub.expiry_date).getTime() < now.getTime()) {
            docExpired++;
            expiringDocs.push({ name, expiryDate: sub.expiry_date.toISOString() });
          } else if (sub.expiry_date && new Date(sub.expiry_date).getTime() - now.getTime() < thirtyDays) {
            docExpiring++;
            docApproved++;
            expiringDocs.push({ name, expiryDate: sub.expiry_date.toISOString() });
          } else {
            docApproved++;
          }
        } else if (sub.status === 'rejected') {
          docRejected++;
        } else {
          docPending++;
        }
      }
    }

    // ─── Training ───────────────────────────────────────────────────────
    const progressRows = trainingIds.length > 0
      ? await prismaClient.user_training_progress.findMany({
          where: { user_id: user.id, training_library_id: { in: trainingIds } },
        })
      : [];
    const progressMap = new Map(progressRows.map((p) => [String(p.training_library_id), p]));

    let trainCompleted = 0, trainInProgress = 0, trainNotStarted = 0;
    for (const tid of trainingIds) {
      const p = progressMap.get(String(tid));
      if (!p || p.status === 'not_started') trainNotStarted++;
      else if (p.status === 'completed') trainCompleted++;
      else trainInProgress++;
    }

    // ─── Overall compliance ─────────────────────────────────────────────
    const totalItems = docIds.length + trainingIds.length;
    const compliantItems = docApproved + trainCompleted;
    const compliancePercent = totalItems > 0 ? Math.round((compliantItems / totalItems) * 100) : 100;

    return res.status(200).json({
      success: true,
      data: {
        compliancePercent,
        documents: {
          total: docIds.length,
          submitted: docSubmitted,
          approved: docApproved,
          pending: docPending,
          rejected: docRejected,
          missing: docMissing,
          expired: docExpired,
          expiring: docExpiring,
        },
        training: {
          total: trainingIds.length,
          completed: trainCompleted,
          inProgress: trainInProgress,
          notStarted: trainNotStarted,
        },
        missingDocuments: missingDocs,
        expiringDocuments: expiringDocs,
      },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load compliance';
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * GET /my-training?companyId=
 *
 * Returns training items required by the worker's role assignments at a company.
 * Each item includes:
 *   - training library metadata (name, details, attachments)
 *   - worker's completion progress (not_started / in_progress / completed)
 */
router.get('/my-training', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const companyId =
    typeof req.query.companyId === 'string' && req.query.companyId.trim()
      ? req.query.companyId.trim()
      : null;
  if (!companyId) return res.status(400).json({ success: false, error: 'companyId is required' });

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'Complete your profile first' });

    // Collect training IDs from role requirements
    const [userRoles, userDetail] = await Promise.all([
      prismaClient.user_role.findMany({
        where: { user_id: user.id },
        include: {
          roles: {
            where: { company_id: companyId },
            include: { roles_details: true },
          },
        },
      }),
      prismaClient.user_details.findFirst({
        where: { user_id: user.id },
        select: { job_type: true },
      }),
    ]);

    const trainingIdSet = new Set<bigint>();
    const roleTrainingMap: Record<string, string> = {};
    for (const ur of userRoles) {
      if (!ur.roles) continue;
      for (const rd of ur.roles.roles_details) {
        if (rd.ref_table === 'training_library' && rd.ref_id != null) {
          trainingIdSet.add(rd.ref_id);
          roleTrainingMap[String(rd.ref_id)] = ur.roles.name ?? 'Unknown role';
        }
      }
    }

    if (userDetail?.job_type) {
      const designationRole = await prismaClient.roles.findFirst({
        where: {
          id: userDetail.job_type,
          company_id: companyId,
        },
        include: { roles_details: true },
      });
      if (designationRole) {
        for (const rd of designationRole.roles_details) {
          if (rd.ref_table === 'training_library' && rd.ref_id != null) {
            trainingIdSet.add(rd.ref_id);
            if (!roleTrainingMap[String(rd.ref_id)]) {
              roleTrainingMap[String(rd.ref_id)] = designationRole.name ?? 'Unknown role';
            }
          }
        }
      }
    }

    const trainingIds = Array.from(trainingIdSet);

    // Fetch training library entries with attachments
    const items = trainingIds.length > 0
      ? await prismaClient.training_library.findMany({
          where: { id: { in: trainingIds } },
          include: { training_library_attachments: true },
        })
      : [];

    // Fetch user's progress
    const progress = trainingIds.length > 0
      ? await prismaClient.user_training_progress.findMany({
          where: { user_id: user.id, training_library_id: { in: trainingIds } },
        })
      : [];
    const progressMap = new Map(progress.map((p) => [String(p.training_library_id), p]));

    const data = items.map((item) => {
      const p = progressMap.get(String(item.id));
      return {
        trainingLibraryId: String(item.id),
        name: item.name ?? 'Training',
        details: item.details ?? '',
        requiredByRole: roleTrainingMap[String(item.id)] ?? '',
        status: p?.status ?? 'not_started',
        completedAt: p?.completed_at?.toISOString() ?? null,
        attachments: item.training_library_attachments.map((a) => ({
          id: String(a.id),
          type: a.type ?? 'link',
          link: a.link ?? '',
        })),
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to load training';
    return res.status(400).json({ success: false, error: msg });
  }
});

/**
 * POST /my-training/:id/complete
 *
 * Worker marks a training item as completed.
 * Creates or updates the user_training_progress record.
 */
router.post('/my-training/:id/complete', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  try {
    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: uid },
      select: { id: true },
    });
    if (!user) return res.status(404).json({ success: false, error: 'Complete your profile first' });

    const trainingId = BigInt(String(req.params.id));

    // Verify training exists
    const training = await prismaClient.training_library.findFirst({
      where: { id: trainingId },
    });
    if (!training) return res.status(404).json({ success: false, error: 'Training not found' });

    // Upsert progress
    await prismaClient.user_training_progress.upsert({
      where: {
        user_id_training_library_id: {
          user_id: user.id,
          training_library_id: trainingId,
        },
      },
      create: {
        user_id: user.id,
        training_library_id: trainingId,
        status: 'completed',
        completed_at: new Date(),
      },
      update: {
        status: 'completed',
        completed_at: new Date(),
        updated_at: new Date(),
      },
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to complete training';
    return res.status(400).json({ success: false, error: msg });
  }
});

/** Mobile: roster check-in with server-side geofence validation (see roster `location_json`). */

router.post('/mobile-attendance-check-in', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as {
    companyId?: string;
    rosterId?: string | null;
    lat?: number;
    lng?: number;
  };
  if (body.lat == null || body.lng == null || typeof body.lat !== 'number' || typeof body.lng !== 'number') {
    return res.status(400).json({ success: false, error: 'lat and lng are required' });
  }
  if (!body.companyId?.trim()) {
    return res.status(400).json({ success: false, error: 'companyId is required' });
  }
  try {
    const data = await authService.mobileAttendanceCheckIn(uid, {
      companyId: body.companyId,
      rosterId: body.rosterId ?? null,
      lat: body.lat,
      lng: body.lng,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Check-in failed';
    const code =
      error instanceof Error && (error as Error & { code?: string }).code === 'OUTSIDE_GEOFENCE'
        ? 'OUTSIDE_GEOFENCE'
        : undefined;
    return res.status(400).json({ success: false, error: message, code });
  }
});

/** Mobile: roster check-out (same geofence rules as check-in when configured). */
router.post('/mobile-attendance-check-out', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }
  const body = req.body as {
    companyId?: string;
    rosterId?: string | null;
    lat?: number;
    lng?: number;
  };
  if (body.lat == null || body.lng == null || typeof body.lat !== 'number' || typeof body.lng !== 'number') {
    return res.status(400).json({ success: false, error: 'lat and lng are required' });
  }
  if (!body.companyId?.trim()) {
    return res.status(400).json({ success: false, error: 'companyId is required' });
  }
  try {
    const data = await authService.mobileAttendanceCheckOut(uid, {
      companyId: body.companyId,
      rosterId: body.rosterId ?? null,
      lat: body.lat,
      lng: body.lng,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Check-out failed';
    const code =
      error instanceof Error && (error as Error & { code?: string }).code === 'OUTSIDE_GEOFENCE'
        ? 'OUTSIDE_GEOFENCE'
        : undefined;
    return res.status(400).json({ success: false, error: message, code });
  }
});

/** Admin: get all workers' attendance status for a given date (defaults to today).
 *  Returns aggregated info (total duration, session count) for the summary row.
 */
router.get('/team-attendance-today', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const companyId = actor.companyId;

    // Optional dept filter for admins, or forced for supervisors
    const requestedDeptId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() || null : null;
    let effectiveDeptIds: string[] | null = null;
    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedGroupIds.length === 0) return res.status(200).json({ success: true, data: [] });
      if (requestedDeptId) {
        effectiveDeptIds = actor.supervisedGroupIds.includes(requestedDeptId) ? [requestedDeptId] : [];
      } else {
        effectiveDeptIds = actor.supervisedGroupIds;
      }
    } else if (requestedDeptId) {
      effectiveDeptIds = [requestedDeptId];
    }

  // Optional date param — e.g. ?date=2026-05-20 (YYYY-MM-DD, local)
  const dateParam = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : null;
  const baseDate = dateParam ? new Date(dateParam) : new Date();
  const dayStart = new Date(baseDate); dayStart.setHours(0, 0, 0, 0);
  const dayEnd   = new Date(baseDate); dayEnd.setHours(23, 59, 59, 999);
  const isToday  = new Date().toDateString() === baseDate.toDateString();

    const workers = await prismaClient.users.findMany({
      where: {
        user_company_memberships: { some: { company_id: companyId, status: 'active' } },
        ...(effectiveDeptIds ? { user_group: { some: { group_id: { in: effectiveDeptIds } } } } : {}),
      },
      select: {
        id: true, first_name: true, last_name: true, email: true,
        user_details: { where: { company_id: companyId }, select: { profile_photo: true }, take: 1 },
        user_attendance: {
          where: { check_in_time: { gte: dayStart, lte: dayEnd } },
          orderBy: { check_in_time: 'asc' }, // ascending so first = earliest
          select: { id: true, check_in_time: true, check_out_time: true, check_in_lat: true, check_in_lng: true },
        },
      },
      orderBy: { first_name: 'asc' },
    });

    const now = Date.now();
    const data = workers.map((w) => {
      const sessions = w.user_attendance;

      // First check-in of the day, last check-out
      const firstSession = sessions[0] ?? null;
      const lastSession  = sessions[sessions.length - 1] ?? null;

      // Sum all completed session durations; for the active open session add elapsed if today
      let totalMinutes = 0;
      let hasOpenSession = false;
      for (const s of sessions) {
        if (s.check_in_time && s.check_out_time) {
          totalMinutes += Math.round(
            (new Date(s.check_out_time).getTime() - new Date(s.check_in_time).getTime()) / 60000
          );
        } else if (s.check_in_time && !s.check_out_time) {
          hasOpenSession = true;
          if (isToday) {
            totalMinutes += Math.round((now - new Date(s.check_in_time).getTime()) / 60000);
          }
        }
      }

      const hasSessions = sessions.length > 0;
      const status: 'clocked_in' | 'completed' | 'not_in' = !hasSessions
        ? 'not_in'
        : hasOpenSession
          ? 'clocked_in'
          : 'completed';

      return {
        userId: String(w.id),
        name: `${w.first_name ?? ''} ${w.last_name ?? ''}`.trim() || w.email || 'Unknown',
        email: w.email ?? '',
        profilePhoto: w.user_details[0]?.profile_photo ?? null,
        // First check-in time of the day (for display)
        checkInTime:  firstSession?.check_in_time  ? firstSession.check_in_time.toISOString()  : null,
        // Last check-out time (for display)
        checkOutTime: lastSession?.check_out_time  ? lastSession.check_out_time.toISOString()  : null,
        // Location of first check-in (for map pin)
        checkInLat: firstSession?.check_in_lat != null ? Number(firstSession.check_in_lat) : null,
        checkInLng: firstSession?.check_in_lng != null ? Number(firstSession.check_in_lng) : null,
        status,
        // TOTAL duration across all sessions
        totalDurationMinutes: hasSessions ? totalMinutes : null,
        sessionsCount: sessions.length,
      };
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load team attendance';
    return res.status(400).json({ success: false, error: message });
  }
});

/**
 * GET /my-team?departmentId=
 * Manager-centric roster of the actor's team with at-a-glance operational signals:
 * clock status (today), active task load, assigned asset count, and compliance flags.
 * Supervisors are scoped to their supervised departments; admins see the whole company
 * (optionally filtered by department). Batches all aggregates — no per-member queries.
 */
router.get('/my-team', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const companyId = actor.companyId;

    const requestedDeptId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() || null : null;
    let effectiveDeptIds: string[] | null = null;
    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedGroupIds.length === 0) return res.status(200).json({ success: true, data: [] });
      effectiveDeptIds = requestedDeptId
        ? (actor.supervisedGroupIds.includes(requestedDeptId) ? [requestedDeptId] : [])
        : actor.supervisedGroupIds;
    } else if (requestedDeptId) {
      effectiveDeptIds = [requestedDeptId];
    }

    // ── 1. Team members (active memberships, dept-scoped) ──
    const members = await prismaClient.users.findMany({
      where: {
        is_platform_staff: false,
        user_company_memberships: { some: { company_id: companyId, status: 'active' } },
        ...(effectiveDeptIds ? { user_group: { some: { group_id: { in: effectiveDeptIds } } } } : {}),
      },
      select: {
        id: true, first_name: true, last_name: true, email: true,
        user_details: { where: { company_id: companyId }, select: { profile_photo: true, job_type: true, systemrole: true }, take: 1 },
        user_group: {
          where: effectiveDeptIds ? { group_id: { in: effectiveDeptIds } } : { groups: { company_id: companyId } },
          select: { is_primary: true, groups: { select: { id: true, name: true } } },
        },
      },
      orderBy: { first_name: 'asc' },
    });

    const userIds = members.map((m) => m.id);
    if (userIds.length === 0) return res.status(200).json({ success: true, data: [] });

    // Day window for attendance
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(); dayEnd.setHours(23, 59, 59, 999);
    const soonCutoff = new Date(); soonCutoff.setDate(soonCutoff.getDate() + 30);

    // ── 2-5. Batched aggregates ──
    const [attendanceRows, taskAssignments, assetCounts, docs, roleRows] = await Promise.all([
      prismaClient.user_attendance.findMany({
        where: { user_id: { in: userIds }, check_in_time: { gte: dayStart, lte: dayEnd } },
        orderBy: { check_in_time: 'asc' },
        select: { user_id: true, check_in_time: true, check_out_time: true, check_in_lat: true, check_in_lng: true, check_out_lat: true, check_out_lng: true },
      }),
      prismaClient.task_assignments.findMany({
        where: { user_id: { in: userIds } },
        select: { user_id: true, tasks: { select: { status: true } } },
      }),
      prismaClient.user_inventory.groupBy({
        by: ['user_id'],
        where: { user_id: { in: userIds } },
        _count: { _all: true },
      }),
      prismaClient.user_documents.findMany({
        where: { user_id: { in: userIds } },
        select: { user_id: true, status: true, expiry_date: true },
      }),
      prismaClient.roles.findMany({
        where: { id: { in: members.map((m) => m.user_details[0]?.job_type).filter(Boolean) as string[] } },
        select: { id: true, name: true },
      }),
    ]);

    const roleMap = new Map(roleRows.map((r) => [r.id, r.name]));

    // Group attendance by user (ascending → first = earliest, last = latest)
    const attByUser = new Map<string, typeof attendanceRows>();
    for (const a of attendanceRows) {
      const k = String(a.user_id);
      if (!attByUser.has(k)) attByUser.set(k, []);
      attByUser.get(k)!.push(a);
    }

    // Task counts by user
    const taskByUser = new Map<string, { active: number; awaitingApproval: number }>();
    for (const ta of taskAssignments) {
      const k = String(ta.user_id);
      const status = ta.tasks?.status ?? '';
      if (!taskByUser.has(k)) taskByUser.set(k, { active: 0, awaitingApproval: 0 });
      const agg = taskByUser.get(k)!;
      if (status === 'completed') agg.awaitingApproval += 1;
      else if (status === 'assigned' || status === 'pending' || status === 'in_progress') agg.active += 1;
    }

    const assetByUser = new Map(assetCounts.map((c) => [String(c.user_id), c._count._all]));

    // Document flags by user
    const docByUser = new Map<string, { pending: number; expiringSoon: number }>();
    for (const d of docs) {
      const k = String(d.user_id);
      if (!docByUser.has(k)) docByUser.set(k, { pending: 0, expiringSoon: 0 });
      const agg = docByUser.get(k)!;
      if (d.status === 'pending') agg.pending += 1;
      if (d.expiry_date && new Date(d.expiry_date) <= soonCutoff) agg.expiringSoon += 1;
    }

    const now = Date.now();
    const data = members.map((m) => {
      const k = String(m.id);
      const d = m.user_details[0];
      const sessions = attByUser.get(k) ?? [];

      let hasOpen = false;
      let totalMinutes = 0;
      for (const s of sessions) {
        if (s.check_in_time && s.check_out_time) {
          totalMinutes += Math.round((new Date(s.check_out_time).getTime() - new Date(s.check_in_time).getTime()) / 60000);
        } else if (s.check_in_time && !s.check_out_time) {
          hasOpen = true;
          totalMinutes += Math.round((now - new Date(s.check_in_time).getTime()) / 60000);
        }
      }
      const first = sessions[0] ?? null;
      const last = sessions[sessions.length - 1] ?? null;
      const clockStatus: 'clocked_in' | 'completed' | 'not_in' = sessions.length === 0 ? 'not_in' : hasOpen ? 'clocked_in' : 'completed';

      // Last known location today: latest check-out if present, else latest check-in
      const lastLat = last?.check_out_lat ?? last?.check_in_lat ?? null;
      const lastLng = last?.check_out_lng ?? last?.check_in_lng ?? null;

      const tasks = taskByUser.get(k) ?? { active: 0, awaitingApproval: 0 };
      const docFlags = docByUser.get(k) ?? { pending: 0, expiringSoon: 0 };
      const primaryDept = m.user_group.find((g) => g.is_primary)?.groups ?? m.user_group[0]?.groups ?? null;

      return {
        id: k,
        name: `${m.first_name ?? ''} ${m.last_name ?? ''}`.trim() || m.email || 'Unknown',
        email: m.email ?? '',
        profilePhoto: d?.profile_photo ?? null,
        systemrole: d?.systemrole ?? 'employee',
        designationName: d?.job_type ? (roleMap.get(d.job_type) ?? null) : null,
        department: primaryDept ? { id: primaryDept.id, name: primaryDept.name } : null,
        clockStatus,
        checkInTime: first?.check_in_time ? first.check_in_time.toISOString() : null,
        checkOutTime: last?.check_out_time ? last.check_out_time.toISOString() : null,
        totalMinutesToday: sessions.length > 0 ? totalMinutes : null,
        lastLat: lastLat != null ? Number(lastLat) : null,
        lastLng: lastLng != null ? Number(lastLng) : null,
        activeTaskCount: tasks.active,
        awaitingApprovalCount: tasks.awaitingApproval,
        assetCount: assetByUser.get(k) ?? 0,
        docsPending: docFlags.pending,
        docsExpiringSoon: docFlags.expiringSoon,
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load team';
    return res.status(400).json({ success: false, error: message });
  }
});

/**
 * GET /worker-attendance-sessions?userId=&date=YYYY-MM-DD&companyId=
 * Returns all individual attendance sessions for a specific worker on a given date.
 * Used by the per-worker detail drawer in the client.
 */
router.get('/worker-attendance-sessions', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });

  const companyId = typeof req.query.companyId === 'string' && req.query.companyId.trim() ? req.query.companyId.trim() : null;
  const userId    = typeof req.query.userId    === 'string' && req.query.userId.trim()    ? req.query.userId.trim()    : null;
  const dateParam = typeof req.query.date      === 'string' && req.query.date.trim()      ? req.query.date.trim()      : null;

  if (!companyId) return res.status(400).json({ success: false, error: 'companyId is required' });
  if (!userId)    return res.status(400).json({ success: false, error: 'userId is required' });

  const baseDate = dateParam ? new Date(dateParam) : new Date();
  const dayStart = new Date(baseDate); dayStart.setHours(0, 0, 0, 0);
  const dayEnd   = new Date(baseDate); dayEnd.setHours(23, 59, 59, 999);
  const isToday  = new Date().toDateString() === baseDate.toDateString();

  try {
    const sessions = await prismaClient.user_attendance.findMany({
      where: {
        user_id: BigInt(userId),
        check_in_time: { gte: dayStart, lte: dayEnd },
        roster_templates: { company_id: companyId },
      },
      orderBy: { check_in_time: 'asc' },
      select: {
        id: true,
        check_in_time: true,
        check_out_time: true,
        check_in_lat: true,
        check_in_lng: true,
        check_out_lat: true,
        check_out_lng: true,
        check_in_status: true,
        roster_templates: { select: { name: true } },
      },
    });

    const now = Date.now();
    const data = sessions.map((s) => {
      const checkIn  = s.check_in_time;
      const checkOut = s.check_out_time;
      const durationMinutes = checkIn && checkOut
        ? Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000)
        : checkIn && isToday
          ? Math.round((now - new Date(checkIn).getTime()) / 60000)
          : null;
      return {
        id: Number(s.id),
        checkInTime:  checkIn  ? checkIn.toISOString()  : null,
        checkOutTime: checkOut ? checkOut.toISOString() : null,
        checkInLat:  s.check_in_lat  != null ? Number(s.check_in_lat)  : null,
        checkInLng:  s.check_in_lng  != null ? Number(s.check_in_lng)  : null,
        checkOutLat: s.check_out_lat != null ? Number(s.check_out_lat) : null,
        checkOutLng: s.check_out_lng != null ? Number(s.check_out_lng) : null,
        rosterName: s.roster_templates?.name ?? null,
        status: !checkIn ? 'not_in' : !checkOut ? 'clocked_in' : 'completed',
        durationMinutes,
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load worker sessions';
    return res.status(400).json({ success: false, error: message });
  }
});



router.post('/team-users', requireSupabaseAuth, async (req: Request, res: Response) => {

  const actorEmail = getEmailFromSession(req);
  if (!actorEmail) {
    return res.status(400).json({ error: 'Could not read email from auth session' });
  }

  const body = req.body as {
    companyId?: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    email?: string;
    password?: string;
    role?: 'admin' | 'supervisor' | 'accountant' | 'employee';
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
  };

  if (!body.companyId || !body.firstName || !body.lastName || !body.email || !body.password || !body.role) {
    return res.status(400).json({ error: 'Missing required user creation fields' });
  }

  try {
    const data = await authService.createTeamUser({
      actorEmail,
      companyId: body.companyId,
      firstName: body.firstName,
      middleName: body.middleName,
      lastName: body.lastName,
      email: body.email,
      password: body.password,
      role: body.role,
      phoneNumber: body.phoneNumber,
      dob: body.dob,
      gender: body.gender,
      address: body.address,
      city: body.city,
      state: body.state,
      postalCode: body.postalCode,
      country: body.country,
      jobType: body.jobType,
      medicalCondition: body.medicalCondition,
      incidentHistory: body.incidentHistory,
      code: body.code,
      emergencyContactName: body.emergencyContactName,
      emergencyContactPhone: body.emergencyContactPhone,
    });
    return res.status(201).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Team user creation failed';
    return res.status(400).json({ success: false, error: message });
  }
});

router.get('/team-users', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : null;

    let effectiveDeptIds: string[] | null = null;
    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedGroupIds.length === 0) return res.status(200).json({ success: true, data: [], meta: { total: 0 } });
      if (departmentId) {
        effectiveDeptIds = actor.supervisedGroupIds.includes(departmentId) ? [departmentId] : [];
      } else {
        effectiveDeptIds = actor.supervisedGroupIds;
      }
    } else if (departmentId) {
      effectiveDeptIds = [departmentId];
    }

    const whereClause: any = {
      company_id: actor.companyId,
    };

    const userFilters: any[] = [];
    
    if (effectiveDeptIds) {
      userFilters.push({ user_group: { some: { group_id: { in: effectiveDeptIds } } } });
    }

    if (q) {
      userFilters.push({
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { first_name: { contains: q, mode: 'insensitive' } },
          { last_name: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    if (userFilters.length > 0) {
      whereClause.users = userFilters.length === 1 ? userFilters[0] : { AND: userFilters };
    }

    const memberships = await prismaClient.user_company_memberships.findMany({
      where: whereClause,
      include: {
        users: {
          select: {
            id: true,
            email: true,
            first_name: true,
            last_name: true,
            user_details: {
              where: { company_id: actor.companyId },
              select: {
                systemrole: true,
                job_type: true,
                phone_number: true,
                status: true,
                profile_photo: true,
              },
            },
          },
        },
      },
      orderBy: { id: 'desc' },
    });

    // Deduplicate by user_id. Prioritize 'active' over 'released'
    const userMembershipMap = new Map<string, typeof memberships[0]>();
    for (const m of memberships) {
      const uid = String(m.user_id);
      if (!userMembershipMap.has(uid)) {
        userMembershipMap.set(uid, m);
      } else {
        const existing = userMembershipMap.get(uid)!;
        if (m.status === 'active' && existing.status !== 'active') {
          userMembershipMap.set(uid, m);
        }
      }
    }
    const uniqueMemberships = Array.from(userMembershipMap.values());

    // Apply pagination manually after deduplication to ensure correct count
    const paginatedMemberships = uniqueMemberships.slice(skip, skip + (take || 50));

    const data = paginatedMemberships.map(m => {
      const u = m.users;
      const d = u?.user_details?.[0];
      return {
        id: String(u?.id),
        email: u?.email,
        first_name: u?.first_name,
        last_name: u?.last_name,  
        status: m.status,
        user_details: {
          systemrole: d?.systemrole,
          job_type: d?.job_type,
          phone: d?.phone_number,
          profile_photo: d?.profile_photo,
        }
      };
    });

    // Populate designation names
    const roleIds = data.map(d => d.user_details.job_type).filter(Boolean) as string[];
    let roleMap: Record<string, string> = {};
    if (roleIds.length > 0) {
      const roles = await prismaClient.roles.findMany({
        where: { id: { in: roleIds } },
        select: { id: true, name: true }
      });
      roleMap = roles.reduce((acc, r) => ({ ...acc, [r.id]: r.name }), {});
    }

    const finalData = data.map(d => ({
      ...d,
      user_details: {
        ...d.user_details,
        designation_name: d.user_details.job_type ? roleMap[d.user_details.job_type] : null
      }
    }));

    return res.status(200).json({ success: true, data: finalData, meta: { total: uniqueMemberships.length } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch team users';
    return res.status(400).json({ success: false, error: message });
  }
});

router.get('/team-users/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const userId = BigInt(String(req.params.id));

    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: userId, company_id: actor.companyId },
      include: {
        users: {
          include: {
            // Prefer company-scoped details, fall back to global
            user_details: {
              where: { company_id: actor.companyId },
              orderBy: { id: 'desc' as const },
              take: 1,
            },
          },
        },
      },
    });

    if (!membership || !membership.users) {
      return res.status(404).json({ success: false, error: 'Employee not found' });
    }

    // If no company-scoped detail, fall back to global (null company_id)
    let d: typeof membership.users.user_details[0] | null = membership.users.user_details?.[0] ?? null;
    if (!d) {
      d = await prismaClient.user_details.findFirst({
        where: { user_id: userId, company_id: null },
        orderBy: { id: 'desc' as const },
      }) ?? null;
    }

    const u = membership.users;

    return res.status(200).json({
      success: true,
      data: {
        id: String(u.id),
        email: u.email,
        first_name: u.first_name,
        middle_name: u.middle_name,
        last_name: u.last_name,
        membership_since: (membership as any).created_at ?? null,
        membership_status: membership.status,
        user_details: {
          systemrole: d?.systemrole ?? null,
          profile_photo: d?.profile_photo ?? null,
          profile_completed: d?.profile_completed ?? false,
          // Contact
          phone: d?.phone_number ?? null,
          // Personal
          dob: d?.dob ? (d.dob as Date).toISOString().slice(0, 10) : null,
          gender: d?.gender ?? null,
          // Address
          address: d?.address ?? null,
          city: d?.city ?? null,
          state: d?.state ?? null,
          postal_code: d?.postal_code ?? null,
          country: d?.country ?? null,
          // Emergency
          emergency_contact_name: d?.emergency_contact_name ?? null,
          emergency_contact_phone: d?.emergency_conact_number ?? null,
          // Company-specific
          job_type: d?.job_type ?? null,
          code: d?.code ?? null,
          status: membership.status,
        },
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch employee details';
    return res.status(400).json({ success: false, error: message });
  }
});

router.patch('/team-users/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));
    const body = req.body;
    
    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: userId, company_id: actor.companyId }
    });
    if (!membership) {
      return res.status(404).json({ success: false, error: 'Employee not found' });
    }

    await prismaClient.$transaction(async (tx) => {
      // Update User Base
      if (body.first_name !== undefined || body.last_name !== undefined || body.middle_name !== undefined) {
        await tx.users.update({
          where: { id: userId },
          data: {
            ...(body.first_name !== undefined && { first_name: body.first_name }),
            ...(body.last_name !== undefined && { last_name: body.last_name }),
            ...(body.middle_name !== undefined && { middle_name: body.middle_name }),
          }
        });
      }

      // Update User Details
      const detailUpdate: any = {};
      if (body.phone !== undefined) detailUpdate.phone_number = body.phone;
      if (body.address !== undefined) detailUpdate.address = body.address;
      if (body.gender !== undefined) detailUpdate.gender = body.gender;
      if (body.dob !== undefined) detailUpdate.dob = body.dob ? new Date(body.dob) : null;
      if (body.emergency_contact_name !== undefined) detailUpdate.emergency_contact_name = body.emergency_contact_name;
      if (body.emergency_contact_phone !== undefined) detailUpdate.emergency_conact_number = body.emergency_contact_phone;
      if (body.city !== undefined) detailUpdate.city = body.city;
      if (body.state !== undefined) detailUpdate.state = body.state;
      if (body.postal_code !== undefined) detailUpdate.postal_code = body.postal_code;
      if (body.country !== undefined) detailUpdate.country = body.country;
      if (body.medical_condition !== undefined) detailUpdate.medical_condition = body.medical_condition;
      if (body.incident_history !== undefined) detailUpdate.incident_history = body.incident_history;
      if (body.code !== undefined) detailUpdate.code = body.code;
      
      if (body.job_type !== undefined) {
        detailUpdate.job_type = body.job_type;
        // Resolve systemrole via the explicit system_role column — no name-sniffing
        let targetRole = 'employee';
        if (body.job_type) {
          const designation = await prismaClient.roles.findUnique({
            where: { id: body.job_type },
            select: { system_role: true },
          });
          if (designation) {
            const tier = designation.system_role ?? 'worker';
            if (tier === 'admin') targetRole = 'admin';
            else if (tier === 'staff') targetRole = 'supervisor';
            else targetRole = 'employee';
          }
        }
        detailUpdate.systemrole = targetRole;
        
        if (targetRole === 'admin') {
          const existingAdmin = await tx.company_admin.findFirst({
            where: { company_id: actor.companyId, user_id: userId },
          });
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
        } else {
          await tx.company_admin.updateMany({
            where: { company_id: actor.companyId, user_id: userId, is_deleted: false },
            data: { is_deleted: true, deleted_at: new Date() },
          });
        }
      } else if (body.role !== undefined) {
        // Fallback if client is still sending role explicitly without job_type
        detailUpdate.systemrole = body.role;
        if (body.role === 'admin') {
          const existingAdmin = await tx.company_admin.findFirst({
            where: { company_id: actor.companyId, user_id: userId },
          });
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
        } else {
          await tx.company_admin.updateMany({
            where: { company_id: actor.companyId, user_id: userId },
            data: { is_deleted: true, deleted_at: new Date() },
          });
        }
      }

      if (body.status !== undefined) {
        // Update membership status
        await tx.user_company_memberships.update({
          where: { id: membership.id },
          data: { status: body.status }
        });
      }
      
      if (Object.keys(detailUpdate).length > 0) {
        // Mirror the same fallback logic as the GET endpoint:
        // 1. Prefer the company-scoped user_details record
        // 2. Fall back to the global (company_id = null) record that mobile-registered users have
        let d = await tx.user_details.findFirst({
          where: { user_id: userId, company_id: actor.companyId },
          orderBy: { id: 'desc' },
        });
        if (!d) {
          d = await tx.user_details.findFirst({
            where: { user_id: userId, company_id: null },
            orderBy: { id: 'desc' },
          });
        }
        if (d) {
          await tx.user_details.update({ where: { id: d.id }, data: detailUpdate });
        } else {
          // No user_details at all — create a company-scoped one
          await tx.user_details.create({
            data: {
              user_id: userId,
              company_id: actor.companyId,
              ...detailUpdate,
              status: 'active',
              profile_completed: false,
            },
          });
        }
      }
    });

    return res.status(200).json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update employee';
    return res.status(400).json({ success: false, error: message });
  }
});

router.delete('/team-users/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));

    // Soft-release: mark membership as released (not hard-deleted)
    await prismaClient.user_company_memberships.updateMany({
      where: { user_id: userId, company_id: actor.companyId, status: 'active' },
      data: { status: 'released' },
    });

    // Unassign open tasks (remove task_assignments for this user)
    await prismaClient.task_assignments.deleteMany({
      where: { user_id: userId },
    });

    return res.status(200).json({ success: true, message: 'Employee released from company' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to release employee';
    return res.status(400).json({ success: false, error: message });
  }
});

// ─── Release employee (explicit endpoint with reason) ────────────────────────

router.patch('/team-users/:id/release', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const userId = BigInt(String(req.params.id));
    const { reason } = req.body as { reason?: string };

    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: userId, company_id: actor.companyId, status: 'active' },
      select: { id: true },
    });
    if (!membership) {
      return res.status(404).json({ success: false, error: 'Active membership not found' });
    }

    await prismaClient.$transaction(async (tx) => {
      // Soft-release membership
      await tx.user_company_memberships.update({
        where: { id: membership.id },
        data: { status: 'released' },
      });

      // Unassign open task_assignments for this worker
      await tx.task_assignments.deleteMany({
        where: { user_id: userId },
      });

      // Deactivate admin record if applicable
      await tx.company_admin.updateMany({
        where: { user_id: userId, company_id: actor.companyId },
        data: { is_deleted: true },
      });
    });

    // Notify released worker via email (fire-and-forget)
    const [worker, company] = await Promise.all([
      prismaClient.users.findFirst({ where: { id: userId }, select: { email: true, first_name: true } }),
      prismaClient.companies.findUnique({ where: { id: actor.companyId }, select: { name: true } }),
    ]);
    if (worker?.email && company?.name) {
      const { sendExistingUserInvitationEmail } = await import('../../lib/email.service.js');
      sendExistingUserInvitationEmail({
        toEmail: worker.email,
        toFirstName: worker.first_name ?? undefined,
        companyName: company.name,
        role: 'employee',
      }).catch(() => {});
    }

    return res.status(200).json({
      success: true,
      message: 'Employee released from company',
      reason: reason ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to release employee';
    return res.status(400).json({ success: false, error: message });
  }
});

// ─── Revoke pending invitation ────────────────────────────────────────────────

router.delete('/invitations/:invitationId', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const invId = BigInt(String(req.params.invitationId));

    const inv = await prismaClient.invitations.findFirst({
      where: { id: invId, company_id: actor.companyId },
      select: { id: true, status: true },
    });
    if (!inv) {
      return res.status(404).json({ success: false, error: 'Invitation not found' });
    }
    if (inv.status !== 'pending_employee_join') {
      return res.status(400).json({ success: false, error: 'Only pending invitations can be revoked' });
    }

    await prismaClient.invitations.update({
      where: { id: inv.id },
      data: { status: 'revoked', invitation_token: null },
    });

    return res.status(200).json({ success: true, message: 'Invitation revoked' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to revoke invitation';
    return res.status(400).json({ success: false, error: message });
  }
});

// ─── Worker Self-Exit (Mobile App) ────────────────────────────────────────────

router.post('/leave-company', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const supabaseUserId = req.supabaseAuth?.supabaseUserId;
    if (!supabaseUserId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const { companyId } = req.body as { companyId?: string };
    if (!companyId) {
      return res.status(400).json({ success: false, error: 'companyId is required' });
    }

    const user = await prismaClient.users.findFirst({
      where: { supabase_auth_id: supabaseUserId },
      select: { id: true, first_name: true, last_name: true },
    });

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: user.id, company_id: companyId, status: 'active' },
      select: { id: true },
    });

    if (!membership) {
      return res.status(404).json({ success: false, error: 'Active membership not found for this company' });
    }

    await prismaClient.$transaction(async (tx) => {
      // Soft-release membership
      await tx.user_company_memberships.update({
        where: { id: membership.id },
        data: { status: 'released' },
      });

      // Unassign open task_assignments for this worker
      await tx.task_assignments.deleteMany({
        where: { user_id: user.id },
      });

      // Deactivate admin record if applicable
      await tx.company_admin.updateMany({
        where: { user_id: user.id, company_id: companyId },
        data: { is_deleted: true },
      });
    });

    // Fire and forget notification to company admins could be added here later

    return res.status(200).json({ success: true, message: 'You have successfully left the company' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to leave company';
    return res.status(400).json({ success: false, error: message });
  }
});


// ─── Invite by email — smart route (new OR existing user) ────────────────────

/**
 * PRIMARY invite endpoint for the client app.
 * Detects whether the email belongs to an existing WhiteFleet user or not,
 * creates the invitation record, and sends the appropriate email.
 *
 * POST /auth/invite-by-email
 * Body: { email, firstName?, lastName?, role, companyId }
 */
router.post('/invite-by-email', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const body = req.body as {
      email?: string;
      firstName?: string;
      lastName?: string;
      designationId?: string;
      companyId?: string;
      /** Days until this invite expires (e.g. 30). Omit for no expiry. */
      expiresInDays?: number;
    };

    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, error: 'email is required' });
    }
    const firstName = String(body.firstName ?? '').trim();
    const lastName = String(body.lastName ?? '').trim();
    const expiresAt = body.expiresInDays && Number(body.expiresInDays) > 0
      ? new Date(Date.now() + Number(body.expiresInDays) * 86_400_000)
      : null;
    
    // Resolve designation → systemrole via the explicit system_role column (no name-sniffing)
    let role: 'admin' | 'supervisor' | 'accountant' | 'employee' = 'employee';
    let designationId = body.designationId;

    if (designationId) {
      const designation = await prismaClient.roles.findUnique({
        where: { id: designationId },
        select: { system_role: true },
      });
      if (designation) {
        const tier = designation.system_role ?? 'worker';
        if (tier === 'admin') role = 'admin';
        else if (tier === 'staff') role = 'supervisor';
        else role = 'employee';
      } else {
        designationId = undefined; // Invalid designation
      }
    }

    // 1. Get company name for the email
    const company = await prismaClient.companies.findUnique({
      where: { id: actor.companyId },
      select: { name: true },
    });
    const companyName = company?.name ?? 'A company';

    // 2. Check if user already exists on WhiteFleet
    const existingUser = await prismaClient.users.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, first_name: true, last_name: true },
    });

    const { sendNewUserInvitationEmail, sendExistingUserInvitationEmail } = await import('../../lib/email.service.js');

    if (existingUser) {
      // ── Scenario B: existing WhiteFleet user ──
      const data = await authService.inviteExistingUserToCompany({
        actorEmail: actor.email,
        companyId: actor.companyId,
        firstName: firstName || existingUser.first_name || '',
        lastName: lastName || existingUser.last_name || '',
        email,
        role,
        designationId,
      });

      // Send email (fire-and-forget — don't fail the request if email fails)
      sendExistingUserInvitationEmail({
        toEmail: email,
        toFirstName: (existingUser.first_name ?? firstName) || undefined,
        companyName,
        role,
      }).catch((e: unknown) => console.error('[Email] Failed to send existing-user invite:', e));

      return res.status(201).json({
        success: true,
        data: { ...data, isNewUser: false, emailSent: true, companyName },
      });
    } else {
      // ── Scenario A: new user — generate token, create invitation, send registration email ──
      const crypto = await import('node:crypto');
      const inviteToken = crypto.randomUUID();

      const existing = await prismaClient.invitations.findFirst({
        where: { email, company_id: actor.companyId, status: 'pending_employee_join' },
        select: { id: true },
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const invitation = existing
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? await (prismaClient.invitations as any).update({
            where: { id: existing.id },
            data: {
              invitation_token: inviteToken,
              invitee_first_name: firstName || null,
              invitee_last_name: lastName || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              sent_at: new Date(),
              ...(expiresAt !== null ? { expires_at: expiresAt } : {}),
            },
          })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        : await (prismaClient.invitations as any).create({
            data: {
              email,
              company_id: actor.companyId,
              invitation_token: inviteToken,
              status: 'pending_employee_join',
              invitee_first_name: firstName || null,
              invitee_last_name: lastName || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              sent_at: new Date(),
              ...(expiresAt !== null ? { expires_at: expiresAt } : {}),
            },
          });

      // Send registration email (fire-and-forget)
      sendNewUserInvitationEmail({
        toEmail: email,
        toFirstName: firstName || undefined,
        companyName,
        role,
        inviteToken,
      }).catch((e: unknown) => console.error('[Email] Failed to send new-user invite:', e));

      return res.status(201).json({
        success: true,
        data: {
          inviteId: Number(invitation.id),
          inviteEmail: email,
          inviteStatus: invitation.status,
          isNewUser: true,
          emailSent: true,
          companyName,
        },
      });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Invite failed';
    return res.status(400).json({ success: false, error: msg });
  }
});

// ─── Validate invitation token (mobile sign-up pre-fill) ─────────────────────

/**
 * GET /auth/invitation?token=abc123
 * Returns invitation context so the mobile sign-up screen can pre-fill
 * the email and show a company banner before the user registers.
 * Public endpoint — no auth required.
 */
router.get('/invitation', async (req: Request, res: Response) => {
  const token = String(req.query.token ?? '').trim();
  if (!token) {
    return res.status(400).json({ success: false, error: 'token is required' });
  }
  try {
    const inv = await prismaClient.invitations.findFirst({
      where: { invitation_token: token },
      include: { companies: { select: { name: true, logo: true } } },
    });
    if (!inv) {
      return res.status(404).json({ success: false, error: 'Invitation not found or expired', valid: false });
    }
    const alreadyAccepted = inv.status === 'accepted_employee_join';
    return res.status(200).json({
      success: true,
      data: {
        valid: true,
        alreadyAccepted,
        companyName: inv.companies?.name ?? '',
        companyLogo: (inv.companies as any)?.logo ?? null,
        inviteeEmail: inv.email ?? '',
        inviteeFirstName: inv.invitee_first_name ?? null,
        inviteeLastName: inv.invitee_last_name ?? null,
        role: inv.invited_systemrole ?? 'employee',
        invitationId: Number(inv.id),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: stringifyError(error) });
  }
});

// ─── Resend invitation email ──────────────────────────────────────────────────

router.post('/resend-invitation', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const { invitationId } = req.body as { invitationId?: string | number };
    if (!invitationId) return res.status(400).json({ success: false, error: 'invitationId required' });

    const inv = await prismaClient.invitations.findFirst({
      where: { id: BigInt(String(invitationId)), company_id: actor.companyId },
      include: { companies: { select: { name: true } } },
    });
    if (!inv) return res.status(404).json({ success: false, error: 'Invitation not found' });

    const companyName = inv.companies?.name ?? 'A company';
    const { sendNewUserInvitationEmail, sendExistingUserInvitationEmail } = await import('../../lib/email.service.js');

    if (inv.invitation_token) {
      // New user — resend registration email
      const newToken = (await import('node:crypto')).randomUUID();
      await prismaClient.invitations.update({ where: { id: inv.id }, data: { invitation_token: newToken, sent_at: new Date() } });
      await sendNewUserInvitationEmail({
        toEmail: inv.email ?? '',
        toFirstName: inv.invitee_first_name ?? undefined,
        companyName,
        role: inv.invited_systemrole ?? 'employee',
        inviteToken: newToken,
      });
    } else {
      // Existing user — resend app notification email
      await sendExistingUserInvitationEmail({
        toEmail: inv.email ?? '',
        toFirstName: inv.invitee_first_name ?? undefined,
        companyName,
        role: inv.invited_systemrole ?? 'employee',
      });
    }

    await prismaClient.invitations.update({ where: { id: inv.id }, data: { sent_at: new Date() } });
    return res.status(200).json({ success: true, message: 'Invitation resent' });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ─── Invitation detail (mobile review screen — before accept/decline) ─────────

router.get('/invitation/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const inv = await (prismaClient.invitations as any).findFirst({
      where: { id: BigInt(String(req.params.id)), status: 'pending_employee_join' },
      include: {
        companies: {
          select: { id: true, name: true, logo: true, abn: true, suburb: true, pre_onboarding_description: true },
        },
      },
    }) as {
      id: bigint; invitee_first_name: string | null; invitee_last_name: string | null;
      expires_at?: Date | null; designation_id: string | null;
      companies?: { id: string; name: string; logo: string | null; abn: string; suburb: string; pre_onboarding_description?: string | null } | null;
    } | null;
    if (!inv) return res.status(404).json({ success: false, error: 'Invitation not found' });

    // Guard against expired invite (column may not exist yet before migration)
    if (inv.expires_at && inv.expires_at < new Date()) {
      return res.status(410).json({ success: false, error: 'This invitation has expired' });
    }

    // Resolve designation + its compliance requirements
    let designation: { name: string; details: string | null; documentRequirements: string[]; trainingRequirements: string[] } | null = null;
    if (inv.designation_id) {
      const role = await prismaClient.roles.findUnique({
        where: { id: inv.designation_id },
        include: { roles_details: true },
      });
      if (role) {
        const docIds = role.roles_details
          .filter((d) => d.ref_table === 'document_library')
          .map((d) => d.ref_name ?? '');
        const trainingIds = role.roles_details
          .filter((d) => d.ref_table === 'training_library')
          .map((d) => d.ref_name ?? '');
        designation = { name: role.name, details: role.details, documentRequirements: docIds, trainingRequirements: trainingIds };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        invitationId: Number(inv.id),
        inviteeFirstName: inv.invitee_first_name,
        inviteeLastName: inv.invitee_last_name,
        expiresAt: inv.expires_at?.toISOString() ?? null,
        company: inv.companies
          ? {
              id: inv.companies.id,
              name: inv.companies.name,
              logo: inv.companies.logo ?? null,
              abn: inv.companies.abn,
              suburb: inv.companies.suburb,
              preOnboardingDescription: inv.companies.pre_onboarding_description ?? null,
            }
          : null,
        designation,
      },
    });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ─── Decline invitation (mobile worker declines a company invite) ─────────────

router.post('/decline-company-invitation', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    const { invitationId, reason } = req.body as { invitationId?: string | number; reason?: string };
    if (!invitationId) return res.status(400).json({ success: false, error: 'invitationId required' });

    // Resolve the caller's email — prefer local users row, fall back to Supabase JWT email.
    // This allows workers without a profile yet to decline an invitation.
    const localUser = await prismaClient.users.findFirst({ where: { supabase_auth_id: uid }, select: { id: true, email: true } });
    const callerEmail = (localUser?.email ?? req.supabaseAuth?.email ?? '').trim().toLowerCase();
    if (!callerEmail) return res.status(404).json({ success: false, error: 'Could not identify caller email' });

    const inv = await prismaClient.invitations.findFirst({
      where: {
        id: BigInt(String(invitationId)),
        email: { equals: callerEmail, mode: 'insensitive' },
        status: 'pending_employee_join',
      },
      select: { id: true },
    });
    if (!inv) return res.status(404).json({ success: false, error: 'Invitation not found or already handled' });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (prismaClient.invitations as any).update({
      where: { id: inv.id },
      data: { status: 'declined_employee_join', ...(reason?.trim() ? { rejection_reason: reason.trim() } : {}) },
    });
    return res.status(200).json({ success: true, message: 'Invitation declined' });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ─── Invite Existing WhiteFleet User ─────────────────────────────────────────

/**
 * Invite an existing WhiteFleet account holder to join this company.
 * Unlike POST /team-users (which creates a new Supabase auth user),
 * this only creates an invitation record. The worker accepts it on mobile.
 */
router.post('/invite-existing-user', requireSupabaseAuth, async (req: Request, res: Response) => {
  const actorEmail = getEmailFromSession(req);
  if (!actorEmail) {
    return res.status(400).json({ success: false, error: 'Could not read email from auth session' });
  }

  const body = req.body as {
    companyId?: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    email?: string;
    role?: 'admin' | 'supervisor' | 'accountant' | 'employee';
    phoneNumber?: string;
  };

  if (!body.companyId || !body.firstName || !body.lastName || !body.email || !body.role) {
    return res.status(400).json({
      success: false,
      error: 'companyId, firstName, lastName, email, and role are required',
    });
  }

  try {
    const data = await authService.inviteExistingUserToCompany({
      actorEmail,
      companyId: body.companyId,
      firstName: body.firstName,
      middleName: body.middleName,
      lastName: body.lastName,
      email: body.email,
      role: body.role,
      phoneNumber: body.phoneNumber,
    });
    return res.status(201).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invite failed';
    const lower = message.toLowerCase();
    const status =
      lower.includes('only company admins') || lower.includes('forbidden') ? 403 : 400;
    return res.status(status).json({ success: false, error: message });
  }
});

// ─── List pending invitations for a company (admin view) ─────────────────────

/**
 * Returns all invitations with status 'pending_employee_join' for the company.
 * Used by the client app to show invited-but-not-yet-active workers alongside
 * the active team-users list.
 */
router.get('/company-invitations', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);

    const invitations = await prismaClient.invitations.findMany({
      where: {
        company_id: actor.companyId,
        status: 'pending_employee_join',
      },
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        sent_at: true,
        invitee_first_name: true,
        invitee_last_name: true,
        invited_systemrole: true,
        designation_id: true,
        invited_by_user_id: true,
        intended_group_id: true,
        invited_by_user: {
          select: { first_name: true, last_name: true },
        },
        intended_group: {
          select: { id: true, name: true },
        },
      },
      orderBy: { sent_at: 'desc' },
    });

    const roleIds = invitations.map(i => i.designation_id).filter(Boolean) as string[];
    let roleMap: Record<string, string> = {};
    if (roleIds.length > 0) {
      const roles = await prismaClient.roles.findMany({
        where: { id: { in: roleIds } },
        select: { id: true, name: true }
      });
      roleMap = roles.reduce((acc, r) => ({ ...acc, [r.id]: r.name }), {});
    }

    const data = invitations.map((inv) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const i = inv as any;
      return {
        id: String(inv.id),
        email: inv.email,
        first_name: inv.invitee_first_name,
        last_name: inv.invitee_last_name,
        phone: inv.phone ?? null,
        role: inv.invited_systemrole ?? 'employee',
        designation_id: inv.designation_id ?? null,
        designation_name: inv.designation_id ? roleMap[inv.designation_id] : null,
        status: 'invited' as const,
        sentAt: inv.sent_at?.toISOString() ?? null,
        // Supervisor invite enrichment (new fields — pending prisma generate)
        intendedGroupId: i.intended_group_id ?? null,
        intendedGroupName: i.intended_group?.name ?? null,
        invitedByUserId: i.invited_by_user_id ? String(i.invited_by_user_id) : null,
        invitedByName: i.invited_by_user
          ? `${i.invited_by_user.first_name ?? ''} ${i.invited_by_user.last_name ?? ''}`.trim() || null
          : null,
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list invitations';
    return res.status(400).json({ success: false, error: message });
  }
});


// ─── Holidays ───────────────────────────────────────────────────────────────

router.get('/holidays', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const rows = await prismaClient.company_holidays.findMany({
      where: { company_id: actor.companyId },
      orderBy: { date: 'asc' },
    });
    const data = rows.map((r) => ({
      id: String(r.id),
      name: r.name,
      date: r.date.toISOString().slice(0, 10),
      description: r.description ?? null,
      company_id: r.company_id,
    }));
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.post('/holidays', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const { name, date, description } = req.body as { name?: string; date?: string; description?: string };
    if (!name?.trim() || !date) return res.status(400).json({ success: false, error: 'name and date are required' });
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) return res.status(400).json({ success: false, error: 'Invalid date' });
    const row = await prismaClient.company_holidays.create({
      data: { company_id: actor.companyId, name: name.trim(), date: parsedDate, description: description?.trim() || null, updated_at: new Date() },
    });
    return res.status(201).json({ success: true, data: { id: String(row.id), name: row.name, date: row.date.toISOString().slice(0, 10), description: row.description } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.patch('/holidays/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const { name, date, description } = req.body as { name?: string; date?: string; description?: string };
    const row = await prismaClient.company_holidays.findFirst({ where: { id, company_id: actor.companyId } });
    if (!row) return res.status(404).json({ success: false, error: 'Holiday not found' });
    const updated = await prismaClient.company_holidays.update({
      where: { id },
      data: {
        name: name?.trim() ?? row.name,
        date: date ? new Date(date) : row.date,
        description: description !== undefined ? (description.trim() || null) : row.description,
        updated_at: new Date(),
      },
    });
    return res.status(200).json({ success: true, data: { id: String(updated.id), name: updated.name, date: updated.date.toISOString().slice(0, 10), description: updated.description } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.delete('/holidays/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const row = await prismaClient.company_holidays.findFirst({ where: { id, company_id: actor.companyId } });
    if (!row) return res.status(404).json({ success: false, error: 'Holiday not found' });
    await prismaClient.company_holidays.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});


// ─── TEAM ATTENDANCE HISTORY (Admin) ──────────────────────────────────────────

/** GET all attendance records for the company with optional date-range and user filter. */
router.get('/team-attendance', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const { from, to, userId, page, departmentId } = req.query as Record<string, string | undefined>;
    const pageNum = Math.max(1, parseInt(page ?? '1', 10));
    const pageSize = 50;

    let effectiveDeptIds: string[] | null = null;
    if (actor.systemrole === 'supervisor') {
      if (actor.supervisedGroupIds.length === 0) return res.status(200).json({ success: true, data: [], meta: { total: 0 } });
      if (departmentId) {
        effectiveDeptIds = actor.supervisedGroupIds.includes(departmentId) ? [departmentId] : [];
      } else {
        effectiveDeptIds = actor.supervisedGroupIds;
      }
    } else if (departmentId) {
      effectiveDeptIds = [departmentId];
    }

    // Build user_id filter by joining company membership and user groups if scoped
    const users = await prismaClient.users.findMany({
      where: {
        user_company_memberships: { some: { company_id: actor.companyId, status: 'active' } },
        ...(effectiveDeptIds ? { user_group: { some: { group_id: { in: effectiveDeptIds } } } } : {}),
      },
      select: { id: true },
    });
    const companyUserIds = users.map((u) => u.id);

    const where: Record<string, unknown> = {
      user_id: userId ? BigInt(userId) : { in: companyUserIds },
      ...(from || to ? {
        check_in_time: {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lte: new Date(new Date(to).setHours(23, 59, 59, 999)) } : {}),
        },
      } : {}),
    };

    const [records, total] = await Promise.all([
      prismaClient.user_attendance.findMany({
        where,
        orderBy: { check_in_time: 'desc' },
        skip: (pageNum - 1) * pageSize,
        take: pageSize,
        include: {
          users: { select: { id: true, first_name: true, last_name: true, email: true, user_details: { select: { profile_photo: true }, take: 1 } } },
          roster_templates: { select: { id: true, name: true } },
        },
      }),
      prismaClient.user_attendance.count({ where }),
    ]);

    const data = records.map((r) => {
      const durationMs =
        r.check_in_time && r.check_out_time
          ? new Date(r.check_out_time).getTime() - new Date(r.check_in_time).getTime()
          : null;
      return {
        id: String(r.id),
        userId: String(r.user_id),
        userName: `${r.users?.first_name ?? ''} ${r.users?.last_name ?? ''}`.trim() || r.users?.email,
        userEmail: r.users?.email ?? null,
        profilePhoto: r.users?.user_details?.[0]?.profile_photo ?? null,
        checkInTime: r.check_in_time?.toISOString() ?? null,
        checkOutTime: r.check_out_time?.toISOString() ?? null,
        checkInStatus: r.check_in_status ?? null,
        checkOutStatus: r.check_out_status ?? null,
        checkInLat: r.check_in_lat ?? null,
        checkInLng: r.check_in_lng ?? null,
        durationMinutes: durationMs !== null ? Math.round(durationMs / 60000) : null,
        rosterId: r.roster_id ?? null,
        rosterName: r.roster_templates?.name ?? null,
      };
    });

    return res.status(200).json({ success: true, data, total, page: pageNum, pageSize });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Admin: manually create an attendance record for a worker. */
router.post('/team-attendance', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const { userId, checkInTime, checkOutTime, checkInStatus, notes } = req.body as {
      userId?: string; checkInTime?: string; checkOutTime?: string; checkInStatus?: string; notes?: string;
    };
    if (!userId || !checkInTime) return res.status(400).json({ success: false, error: 'userId and checkInTime are required' });
    const record = await prismaClient.user_attendance.create({
      data: {
        user_id: BigInt(userId),
        check_in_time: new Date(checkInTime),
        check_out_time: checkOutTime ? new Date(checkOutTime) : null,
        check_in_status: checkInStatus ?? 'present',
      },
    });
    return res.status(201).json({ success: true, data: { id: String(record.id) } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Admin: edit an attendance record's times and status. */
router.patch('/team-attendance/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    const { checkInTime, checkOutTime, checkInStatus, checkOutStatus } = req.body as Record<string, string | undefined>;
    const updated = await prismaClient.user_attendance.update({
      where: { id },
      data: {
        ...(checkInTime ? { check_in_time: new Date(checkInTime) } : {}),
        ...(checkOutTime ? { check_out_time: new Date(checkOutTime) } : {}),
        ...(checkInStatus ? { check_in_status: checkInStatus } : {}),
        ...(checkOutStatus ? { check_out_status: checkOutStatus } : {}),
      },
    });
    return res.status(200).json({ success: true, data: { id: String(updated.id) } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Admin: delete an erroneous attendance record. */
router.delete('/team-attendance/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = BigInt(String(req.params.id));
    await prismaClient.user_attendance.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── LEAVE TYPES (Company-defined) ────────────────────────────────────────────

router.get('/leave-types', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const rows = await prismaClient.leave_types.findMany({
      where: { company_id: actor.companyId },
      orderBy: { created_at: 'asc' },
    });
    return res.status(200).json({ success: true, data: rows.map((r) => ({ id: r.id, name: r.name, description: r.description, maxDays: r.max_days, color: r.color, isPaid: r.is_paid, status: r.status })) });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.post('/leave-types', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const { name, description, maxDays, color, isPaid } = req.body as { name?: string; description?: string; maxDays?: number; color?: string; isPaid?: boolean };
    if (!name?.trim()) return res.status(400).json({ success: false, error: 'name is required' });
    const row = await prismaClient.leave_types.create({
      data: { company_id: actor.companyId, name: name.trim(), description: description?.trim() || null, max_days: maxDays ?? null, color: color ?? null, is_paid: isPaid !== false },
    });
    return res.status(201).json({ success: true, data: { id: row.id, name: row.name } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.patch('/leave-types/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = String(req.params.id);
    const existing = await prismaClient.leave_types.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Leave type not found' });
    const { name, description, maxDays, color, isPaid, status } = req.body as Record<string, unknown>;
    const updated = await prismaClient.leave_types.update({
      where: { id },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(description !== undefined ? { description: String(description).trim() || null } : {}),
        ...(maxDays !== undefined ? { max_days: maxDays as number | null } : {}),
        ...(color !== undefined ? { color: color as string | null } : {}),
        ...(isPaid !== undefined ? { is_paid: Boolean(isPaid) } : {}),
        ...(status ? { status: String(status) } : {}),
        updated_at: new Date(),
      },
    });
    return res.status(200).json({ success: true, data: { id: updated.id, name: updated.name } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.delete('/leave-types/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = String(req.params.id);
    const existing = await prismaClient.leave_types.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Leave type not found' });
    await prismaClient.leave_types.delete({ where: { id } });
    return res.status(204).send();
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── LEAVE REQUESTS ────────────────────────────────────────────────────────────

/** List leave requests — admins see all; workers see only their own. */
router.get('/leave-requests', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const { status, userId, from, to } = req.query as Record<string, string | undefined>;

    const where: Record<string, unknown> = { company_id: actor.companyId };
    if (status) where.status = status;
    if (userId) where.user_id = BigInt(userId);
    if (from || to) {
      where.start_date = {
        ...(from ? { gte: new Date(from) } : {}),
        ...(to ? { lte: new Date(to) } : {}),
      };
    }

    const rows = await prismaClient.leave_requests.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        users: { select: { id: true, first_name: true, last_name: true, email: true } },
        leave_types: { select: { id: true, name: true, color: true } },
      },
    });

    const data = rows.map((r) => ({
      id: r.id,
      userId: String(r.user_id),
      userName: `${r.users?.first_name ?? ''} ${r.users?.last_name ?? ''}`.trim() || r.users?.email,
      userEmail: r.users?.email ?? null,
      leaveTypeId: r.leave_type_id,
      leaveTypeName: r.leave_types?.name ?? null,
      leaveTypeColor: r.leave_types?.color ?? null,
      startDate: r.start_date.toISOString().slice(0, 10),
      endDate: r.end_date.toISOString().slice(0, 10),
      totalDays: r.total_days,
      reason: r.reason ?? null,
      status: r.status,
      reviewedAt: r.reviewed_at?.toISOString() ?? null,
      reviewNotes: r.review_notes ?? null,
      createdAt: r.created_at.toISOString(),
    }));

    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Worker submits a leave request. */
router.post('/leave-requests', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const { leaveTypeId, startDate, endDate, reason } = req.body as { leaveTypeId?: string; startDate?: string; endDate?: string; reason?: string };
    if (!leaveTypeId || !startDate || !endDate) return res.status(400).json({ success: false, error: 'leaveTypeId, startDate and endDate are required' });

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return res.status(400).json({ success: false, error: 'Invalid date range' });

    const leaveType = await prismaClient.leave_types.findFirst({ where: { id: leaveTypeId, company_id: actor.companyId } });
    if (!leaveType) return res.status(404).json({ success: false, error: 'Leave type not found' });

    // Calculate working days (Mon-Fri) between dates
    let totalDays = 0;
    const cursor = new Date(start);
    while (cursor <= end) {
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) totalDays++;
      cursor.setDate(cursor.getDate() + 1);
    }

    const row = await prismaClient.leave_requests.create({
      data: {
        company_id: actor.companyId,
        user_id: actor.userId,
        leave_type_id: leaveTypeId,
        start_date: start,
        end_date: end,
        total_days: totalDays,
        reason: reason?.trim() || null,
        status: 'pending',
      },
    });
    return res.status(201).json({ success: true, data: { id: row.id, totalDays } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Admin: approve a leave request. */
router.patch('/leave-requests/:id/approve', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = String(req.params.id);
    const existing = await prismaClient.leave_requests.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Leave request not found' });
    if (existing.status !== 'pending') return res.status(400).json({ success: false, error: 'Only pending requests can be approved' });
    await prismaClient.leave_requests.update({
      where: { id },
      data: { status: 'approved', reviewed_by: actor.userId, reviewed_at: new Date(), updated_at: new Date() },
    });
    return res.status(200).json({ success: true });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Admin: reject a leave request with notes. */
router.patch('/leave-requests/:id/reject', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const id = String(req.params.id);
    const { reviewNotes } = req.body as { reviewNotes?: string };
    const existing = await prismaClient.leave_requests.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Leave request not found' });
    if (existing.status !== 'pending') return res.status(400).json({ success: false, error: 'Only pending requests can be rejected' });
    await prismaClient.leave_requests.update({
      where: { id },
      data: { status: 'rejected', reviewed_by: actor.userId, reviewed_at: new Date(), review_notes: reviewNotes?.trim() || null, updated_at: new Date() },
    });
    return res.status(200).json({ success: true });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/** Cancel a leave request (worker cancels own pending; admin can cancel any). */
router.delete('/leave-requests/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const id = String(req.params.id);
    const existing = await prismaClient.leave_requests.findFirst({ where: { id, company_id: actor.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Leave request not found' });
    if (existing.status !== 'pending') return res.status(400).json({ success: false, error: 'Only pending requests can be cancelled' });
    await prismaClient.leave_requests.update({ where: { id }, data: { status: 'cancelled', updated_at: new Date() } });
    return res.status(200).json({ success: true });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

// ─── PAYROLL SUMMARY ──────────────────────────────────────────────────────────

/** Aggregate attendance hours per worker for a pay period with pay rate from financial details. */
router.get('/payroll-summary', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);
    const { from, to } = req.query as { from?: string; to?: string };
    if (!from || !to) return res.status(400).json({ success: false, error: 'from and to date params are required' });

    const startDate = new Date(from);
    const endDate = new Date(new Date(to).setHours(23, 59, 59, 999));

    // Get all active company members
    const memberships = await prismaClient.user_company_memberships.findMany({
      where: { company_id: actor.companyId, status: 'active' },
      include: {
        users: {
          select: {
            id: true, first_name: true, last_name: true, email: true, is_platform_staff: true,
            user_attendance: {
              where: { check_in_time: { gte: startDate, lte: endDate }, check_out_time: { not: null } },
              select: { check_in_time: true, check_out_time: true },
            },
            users_bank_details: { select: { account_name: true }, take: 1 },
          },
        },
      },
    });

    // Get financial details (pay rate) for all members
    const userIds = memberships.map((m) => m.user_id);
    const taxInfo = await prismaClient.users_tax_information.findMany({
      where: { user_id: { in: userIds } },
      select: { user_id: true },
    });

    // Build payroll summary
    const data = memberships
      .filter((m) => !m.users?.is_platform_staff)
      .map((m) => {
        const user = m.users;
        const attendance = user?.user_attendance ?? [];
        const totalMinutes = attendance.reduce((sum, att) => {
          if (!att.check_in_time || !att.check_out_time) return sum;
          return sum + Math.round((new Date(att.check_out_time).getTime() - new Date(att.check_in_time).getTime()) / 60000);
        }, 0);
        const totalHours = Math.round((totalMinutes / 60) * 100) / 100;

        return {
          userId: String(m.user_id),
          name: `${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim() || user?.email,
          email: user?.email ?? null,
          totalHours,
          shiftCount: attendance.length,
          // Pay rate requires employee-financial-details — returned as null here, client fetches separately
          payRate: null as number | null,
          payType: null as string | null,
          grossEstimate: null as number | null,
        };
      });

    return res.status(200).json({ success: true, data, period: { from, to } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

export const authController = router;


// ─── POST /auth/invite-worker (Admin or Supervisor) ───────────────────────────
/**
 * Unified invite endpoint accessible by both Company Admins and Department Supervisors.
 * Supervisors are auto-scoped to their departments; they cannot suggest other departments.
 *
 * Body: { email, firstName?, lastName?, designationId?, intendedGroupId? }
 */
router.post('/invite-worker', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const body = req.body as {
      email?: string;
      firstName?: string;
      lastName?: string;
      role?: string;
      designationId?: string;
      intendedGroupId?: string;
      expiresInDays?: number;
    };

    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, error: 'email is required' });
    }

    const firstName = String(body.firstName ?? '').trim();
    const lastName = String(body.lastName ?? '').trim();

    // ── Resolve system role ──────────────────────────────────────────────────
    const VALID_ROLES = ['admin', 'supervisor', 'accountant', 'employee'] as const;
    type SystemRole = (typeof VALID_ROLES)[number];
    let role: SystemRole = 'employee';
    const requestedRole = String(body.role ?? '').trim().toLowerCase();
    const hasExplicitRole = (VALID_ROLES as readonly string[]).includes(requestedRole);
    if (hasExplicitRole) {
      // Only admins may grant elevated access; supervisors always invite plain workers
      role = actor.isAdmin ? (requestedRole as SystemRole) : 'employee';
    }

    const inviteExpiresAt = body.expiresInDays && Number(body.expiresInDays) > 0
      ? new Date(Date.now() + Number(body.expiresInDays) * 86_400_000)
      : null;

    let designationId = body.designationId?.trim() || undefined;
    if (designationId) {
      const designation = await prismaClient.roles.findUnique({
        where: { id: designationId },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        select: { name: true, ...(true ? { system_role: true } : {}) } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      }) as { name: string; system_role?: string | null } | null;
      if (!designation) {
        designationId = undefined;
      } else if (!hasExplicitRole) {
        // Use system_role column if present; fall back to name-sniffing for legacy rows
        const tier = designation.system_role;
        if (tier) {
          if (tier === 'admin') role = 'admin';
          else if (tier === 'staff') role = 'supervisor';
          else role = 'employee';
        } else {
          const n = designation.name.toLowerCase();
          if (n.includes('admin')) role = 'admin';
          else if (n.includes('manager') || n.includes('supervisor')) role = 'supervisor';
          else if (n.includes('accountant')) role = 'accountant';
        }
      }
    }

    // ── Validate / resolve intendedGroupId ───────────────────────────────────
    let intendedGroupId = body.intendedGroupId?.trim() || undefined;
    if (!actor.isAdmin) {
      // Supervisor: must use one of their own departments
      if (intendedGroupId && !actor.supervisedGroupIds.includes(intendedGroupId)) {
        return res.status(403).json({
          success: false,
          error: 'You can only suggest workers for departments you supervise',
        });
      }
      // Auto-fill supervisor's first dept if they didn't provide one
      if (!intendedGroupId && actor.supervisedGroupIds.length > 0) {
        intendedGroupId = actor.supervisedGroupIds[0];
      }
    }

    // ── Company name for email ───────────────────────────────────────────────
    const company = await prismaClient.companies.findUnique({
      where: { id: actor.companyId },
      select: { name: true },
    });
    const companyName = company?.name ?? 'A company';

    const { sendNewUserInvitationEmail, sendExistingUserInvitationEmail } = await import('../../lib/email.service.js');

    // ── Check if user already on WhiteFleet ─────────────────────────────────
    const existingUser = await prismaClient.users.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, first_name: true, last_name: true },
    });

    if (existingUser) {
      // Existing user — create invitation record then send notification email
      const existing = await prismaClient.invitations.findFirst({
        where: { email, company_id: actor.companyId, status: 'pending_employee_join' },
        select: { id: true },
      });
      const invitation = existing
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? await (prismaClient.invitations as any).update({
            where: { id: existing.id },
            data: {
              invitee_first_name: firstName || existingUser.first_name || null,
              invitee_last_name: lastName || existingUser.last_name || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              invited_by_user_id: actor.userId,
              intended_group_id: intendedGroupId || null,
              sent_at: new Date(),
              ...(inviteExpiresAt !== null ? { expires_at: inviteExpiresAt } : {}),
            },
          })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        : await (prismaClient.invitations as any).create({
            data: {
              email,
              company_id: actor.companyId,
              status: 'pending_employee_join',
              invitee_first_name: firstName || existingUser.first_name || null,
              invitee_last_name: lastName || existingUser.last_name || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              invited_by_user_id: actor.userId,
              intended_group_id: intendedGroupId || null,
              sent_at: new Date(),
              ...(inviteExpiresAt !== null ? { expires_at: inviteExpiresAt } : {}),
            },
          });

      sendExistingUserInvitationEmail({
        toEmail: email,
        toFirstName: (existingUser.first_name ?? firstName) || undefined,
        companyName,
        role,
      }).catch((e: unknown) => console.error('[Email] invite-worker existing-user:', e));

      return res.status(201).json({
        success: true,
        data: {
          inviteId: Number(invitation.id),
          isNewUser: false,
          emailSent: true,
          companyName,
          intendedGroupId: intendedGroupId ?? null,
        },
      });
    } else {
      // New user — generate token, send registration email
      const crypto = await import('node:crypto');
      const inviteToken = crypto.randomUUID();

      const existing = await prismaClient.invitations.findFirst({
        where: { email, company_id: actor.companyId, status: 'pending_employee_join' },
        select: { id: true },
      });

      const invitation = existing
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ? await (prismaClient.invitations as any).update({
            where: { id: existing.id },
            data: {
              invitation_token: inviteToken,
              invitee_first_name: firstName || null,
              invitee_last_name: lastName || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              invited_by_user_id: actor.userId,
              intended_group_id: intendedGroupId || null,
              sent_at: new Date(),
              ...(inviteExpiresAt !== null ? { expires_at: inviteExpiresAt } : {}),
            },
          })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        : await (prismaClient.invitations as any).create({
            data: {
              email,
              company_id: actor.companyId,
              invitation_token: inviteToken,
              status: 'pending_employee_join',
              invitee_first_name: firstName || null,
              invitee_last_name: lastName || null,
              invited_systemrole: role,
              designation_id: designationId || null,
              invited_by_user_id: actor.userId,
              intended_group_id: intendedGroupId || null,
              sent_at: new Date(),
              ...(inviteExpiresAt !== null ? { expires_at: inviteExpiresAt } : {}),
            },
          });

      sendNewUserInvitationEmail({
        toEmail: email,
        toFirstName: firstName || undefined,
        companyName,
        role,
        inviteToken,
      }).catch((e: unknown) => console.error('[Email] invite-worker new-user:', e));

      return res.status(201).json({
        success: true,
        data: {
          inviteId: Number(invitation.id),
          isNewUser: true,
          emailSent: true,
          companyName,
          intendedGroupId: intendedGroupId ?? null,
        },
      });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Invite failed';
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── GET /auth/workers/unassigned (Admin only) ────────────────────────────────
/**
 * Returns workers with an active membership in this company but with NO
 * department (user_group) assignments. Also returns any invite suggestion
 * stored when the invite was sent by a supervisor.
 */
router.get('/workers/unassigned', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyAdmin(req);

    // Workers with active membership but no group membership in this company
    const unassignedUsers = await prismaClient.users.findMany({
      where: {
        user_company_memberships: { some: { company_id: actor.companyId, status: 'active' } },
        user_group: { none: { groups: { company_id: actor.companyId } } },
        company_admin: { none: { company_id: actor.companyId, is_deleted: { not: true } } },
      },
      select: {
        id: true,
        first_name: true,
        last_name: true,
        email: true,
        user_details: {
          where: { company_id: actor.companyId },
          select: { profile_photo: true, systemrole: true },
          take: 1,
        },
      },
    });

    // For each unassigned worker, find the latest invitation with a dept suggestion
    const emails = unassignedUsers.map((u) => u.email).filter((e): e is string => e != null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const invitesRaw: any[] = await (prismaClient.invitations as any).findMany({
      where: {
        email: { in: emails, mode: 'insensitive' },
        company_id: actor.companyId,
        status: { in: ['pending_employee_join', 'accepted_employee_join'] },
        intended_group_id: { not: null },
      },
      select: {
        email: true,
        intended_group_id: true,
        intended_group: { select: { name: true } },
        invited_by_user: { select: { first_name: true, last_name: true } },
      },
      orderBy: { sent_at: 'desc' },
    });
    const invites = invitesRaw;

    // Build email → invite suggestion map (latest invite wins)
    const inviteMap = new Map<string, (typeof invites)[0]>();
    for (const inv of invites) {
      if (inv.email && !inviteMap.has(inv.email.toLowerCase())) {
        inviteMap.set(inv.email.toLowerCase(), inv);
      }
    }

    const data = unassignedUsers.map((u) => {
      const detail = u.user_details[0];
      const invite = u.email ? inviteMap.get(u.email.toLowerCase()) : undefined;
      return {
        id: String(u.id),
        name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email || 'Unknown',
        email: u.email ?? '',
        profilePhoto: detail?.profile_photo ?? null,
        role: detail?.systemrole ?? 'employee',
        // Supervisor's dept suggestion from the invite
        suggestedGroupId: invite?.intended_group_id ?? null,
        suggestedGroupName: invite?.intended_group?.name ?? null,
        suggestedByName: invite?.invited_by_user
          ? `${invite.invited_by_user.first_name ?? ''} ${invite.invited_by_user.last_name ?? ''}`.trim()
          : null,
      };
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch unassigned workers';
    const status = msg.startsWith('Forbidden') ? 403 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── POST /auth/workers/:userId/assign-departments ────────────────────────────
/**
 * Assign (or re-assign) a worker to one or more departments.
 * Admin: can assign to any department in the company.
 * Supervisor: can only assign to departments they supervise.
 *
 * Body: { groupIds: string[], primaryGroupId?: string }
 * This is a REPLACE operation — existing dept memberships are removed first.
 */
router.post('/workers/:userId/assign-departments', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const targetUserId = BigInt(String(req.params.userId));
    const body = req.body as { groupIds?: string[]; primaryGroupId?: string };

    const groupIds = Array.isArray(body.groupIds)
      ? body.groupIds.map((id) => String(id).trim()).filter(Boolean)
      : [];

    if (groupIds.length === 0) {
      return res.status(400).json({ success: false, error: 'groupIds must be a non-empty array' });
    }

    const primaryGroupId = body.primaryGroupId?.trim() || groupIds[0];

    // ── Supervisor restriction: can only use their own departments ────────────
    if (!actor.isAdmin) {
      const forbidden = groupIds.filter((id) => !actor.supervisedGroupIds.includes(id));
      if (forbidden.length > 0) {
        return res.status(403).json({
          success: false,
          error: 'You can only assign workers to departments you supervise',
        });
      }
    }

    // ── Verify all groupIds belong to this company ────────────────────────────
    const groups = await prismaClient.groups.findMany({
      where: { id: { in: groupIds }, company_id: actor.companyId },
      select: { id: true },
    });
    if (groups.length !== groupIds.length) {
      return res.status(400).json({
        success: false,
        error: 'One or more department IDs are invalid for this company',
      });
    }

    // ── Verify target worker is a member of this company ─────────────────────
    const membership = await prismaClient.user_company_memberships.findFirst({
      where: { user_id: targetUserId, company_id: actor.companyId, status: 'active' },
      select: { id: true },
    });
    if (!membership) {
      return res.status(404).json({
        success: false,
        error: 'Worker is not an active member of this company',
      });
    }

    await prismaClient.$transaction(async (tx) => {
      // Remove all existing dept memberships for this worker in this company
      const existingGroups = await tx.groups.findMany({
        where: { company_id: actor.companyId },
        select: { id: true },
      });
      const existingGroupIds = existingGroups.map((g) => g.id);

      await tx.user_group.deleteMany({
        where: {
          user_id: targetUserId,
          group_id: { in: existingGroupIds },
        },
      });

      // Create new assignments
      await tx.user_group.createMany({
        data: groupIds.map((gid) => ({
          user_id: targetUserId,
          group_id: gid,
          role: 'employee' as const,
          is_primary: gid === primaryGroupId,
        })),
      });
    });

    return res.status(200).json({
      success: true,
      message: 'Department assignments updated',
      data: { groupIds, primaryGroupId },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Assignment failed';
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});

// ─── GET /auth/workers/:userId/departments (Admin or Supervisor) ──────────────
/**
 * Returns the department memberships for a specific worker in this company.
 */
router.get('/workers/:userId/departments', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const targetUserId = BigInt(String(req.params.userId));

    const memberships = await prismaClient.user_group.findMany({
      where: {
        user_id: targetUserId,
        groups: { company_id: actor.companyId },
      },
      include: {
        groups: { select: { id: true, name: true, status: true } },
      },
    });

    const data = memberships
      .filter((m) => m.groups)
      .map((m) => ({
        groupId: m.group_id,
        groupName: m.groups!.name,
        role: m.role ?? 'employee',
        // is_primary added in schema but pending prisma generate
        isPrimary: (m as any).is_primary ?? false,
      }));

    return res.status(200).json({ success: true, data });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch departments';
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ success: false, error: msg });
  }
});
