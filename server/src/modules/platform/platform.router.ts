import { Router, type Request, type Response } from 'express';
import { prismaClient } from '../../prisma/client';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { platformAuthMiddleware, requirePlatformSuperAdmin } from './platform.middleware';
import { listPendingWalletVerifications, reviewWalletDocument } from '../wallet/wallet.service';
import {
  deleteCompanyForPlatform,
  banUserAccountForPlatform,
  deleteUserAccountForPlatform,
  getCompanyForPlatform,
  listCompaniesForPlatform,
  listPlatformAudit,
  listRegistrationLeadsForPlatform,
  updateCompanyBilling,
  updateCompanyProfileForPlatform,
  updateCompanyRegistrationApproval,
} from './platform.service';
import { listWorkerPoolForPlatform, setWorkerVisibilityForPlatform, createPlatformWorker } from './workers.service';
import { createGlobalOperationsPost, listGlobalOperationsPostsForPlatform } from '../operations-posts/operations-posts.service';
import {
  createPlatformDocument as createPlatformDocumentService,
  deletePlatformDocument as deletePlatformDocumentService,
  getPlatformDocumentById as getPlatformDocumentByIdService,
  listPlatformDocuments as listPlatformDocumentsService,
  updatePlatformDocument as updatePlatformDocumentService,
} from './documents.service';
import {
  createPlatformLibrary,
  listPlatformLibrary,
  updatePlatformLibrary,
} from './content-libraries.service';
import {
  createPlatformRoleTemplate,
  listPlatformRoleTemplates,
  updatePlatformRoleTemplate,
} from './roles.service';
import {
  createPlatformInventoryTemplate,
  listPlatformInventoryTemplates,
  updatePlatformInventoryTemplate,
} from './platform-inventory-templates.service';
import {
  createPlatformTaskTemplate,
  listPlatformTaskTemplates,
  updatePlatformTaskTemplate,
} from './platform-task-templates.service';

const router = Router();

router.use(requireSupabaseAuth);
router.use(platformAuthMiddleware);

router.get('/me', async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const user = await prismaClient.users.findUnique({
    where: { id: req.platform.appUserId },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
      supabase_auth_id: true,
    },
  });
  // Prisma returns BigInt for users.id — JSON.stringify throws without converting.
  const userJson = user
    ? {
        id: user.id.toString(),
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        supabase_auth_id: user.supabase_auth_id,
      }
    : null;
  return res.status(200).json({
    platform: {
      role: req.platform.role,
    },
    user: userJson,
  });
});

router.get('/registration-leads', async (req: Request, res: Response) => {
  try {
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const result = await listRegistrationLeadsForPlatform({ take, skip });
    return res.status(200).json(result);
  } catch (e) {
    console.error('GET /platform/registration-leads', e);
    return res.status(500).json({ error: 'Failed to list registration leads' });
  }
});

router.get('/companies', async (req: Request, res: Response) => {
  try {
    const reg = req.query.registration_approval_status as string | undefined;
    const bill = req.query.billing_status as string | undefined;
    const take = Math.min(Number(req.query.take) || 50, 500);
    const skip = Math.max(Number(req.query.skip) || 0, 0);

    const validReg = ['pending_review', 'approved', 'rejected'] as const;
    const registrationApprovalStatus = validReg.includes(reg as (typeof validReg)[number])
      ? (reg as (typeof validReg)[number])
      : undefined;

    const validBill = ['unpaid', 'active', 'suspended', 'canceled'] as const;
    const billingStatus = validBill.includes(bill as (typeof validBill)[number])
      ? (bill as (typeof validBill)[number])
      : undefined;

    const excludeRaw = req.query.exclude_pending_registration ?? req.query.exclude_pending_review;
    const excludePendingRegistration =
      excludeRaw === '1' ||
      excludeRaw === 'true' ||
      String(excludeRaw).toLowerCase() === 'yes';

    const result = await listCompaniesForPlatform({
      registrationApprovalStatus,
      billingStatus,
      excludePendingRegistration: Boolean(excludePendingRegistration) && !registrationApprovalStatus,
      take,
      skip,
    });
    return res.status(200).json(result);
  } catch (e) {
    console.error('GET /platform/companies', e);
    return res.status(500).json({ error: 'Failed to list companies' });
  }
});

router.get('/companies/:id', async (req: Request, res: Response) => {
  try {
    const companyId = String(req.params.id);
    const company = await getCompanyForPlatform(companyId);
    if (!company) {
      return res.status(404).json({ error: 'Company not found' });
    }
    return res.status(200).json(company);
  } catch (e) {
    console.error('GET /platform/companies/:id', e);
    return res.status(500).json({ error: 'Failed to load company' });
  }
});

router.get('/documents', async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const result = await listPlatformDocumentsService(search);
    return res.status(200).json(result);
  } catch (e) {
    console.error('GET /platform/documents', e);
    return res.status(500).json({ error: 'Failed to list platform documents' });
  }
});

router.get('/documents/:id', async (req: Request, res: Response) => {
  try {
    const id = BigInt(String(req.params.id));
    const item = await getPlatformDocumentByIdService(id);
    if (!item) {
      return res.status(404).json({ error: 'Document not found' });
    }
    return res.status(200).json({ item });
  } catch (e) {
    console.error('GET /platform/documents/:id', e);
    return res.status(500).json({ error: 'Failed to load document' });
  }
});

router.post('/documents', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const body = req.body as {
      name?: string;
      type?: 'upload' | 'attachment';
      details?: string | null;
      expiry_required?: boolean;
      frontside?: boolean;
      backside?: boolean;
      file?: boolean;
      file_length?: number;
      required?: boolean;
      attachment?: string | null;
      status?: 'start' | 'pause' | 'stop';
      collection_mode?: unknown;
      jurisdiction?: unknown;
      wallet_eligible?: boolean;
      wallet_category?: string | null;
      wallet_fields?: unknown;
    };
    if (!body.name?.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    const created = await createPlatformDocumentService(
      {
        name: body.name.trim(),
        type: body.type ?? 'upload',
        details: body.details ?? null,
        expiry_required: body.expiry_required,
        frontside: body.frontside,
        backside: body.backside,
        file: body.file,
        file_length: body.file_length,
        required: body.required,
        attachment: body.attachment ?? null,
        status: body.status ?? 'start',
        collection_mode: body.collection_mode,
        jurisdiction: body.jurisdiction,
        wallet_eligible: body.wallet_eligible,
        wallet_category: body.wallet_category,
        wallet_fields: body.wallet_fields,
      },
      req.platform.appUserId,
    );
    return res.status(201).json(created);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Create failed';
    return res.status(400).json({ error: message });
  }
});

router.patch('/documents/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const body = req.body as {
      name?: string;
      type?: 'upload' | 'attachment';
      details?: string | null;
      expiry_required?: boolean;
      frontside?: boolean;
      backside?: boolean;
      file?: boolean;
      file_length?: number;
      required?: boolean;
      attachment?: string | null;
      status?: 'start' | 'pause' | 'stop';
      collection_mode?: unknown;
      jurisdiction?: unknown;
      wallet_eligible?: boolean;
      wallet_category?: string | null;
      wallet_fields?: unknown;
    };
    const updated = await updatePlatformDocumentService(BigInt(String(req.params.id)), body, req.platform.appUserId);
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    if (message === 'Document not found') {
      return res.status(404).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

router.delete('/documents/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    await deletePlatformDocumentService(BigInt(String(req.params.id)), req.platform.appUserId);
    return res.status(200).json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Delete failed';
    if (message === 'Document not found') {
      return res.status(404).json({ error: message });
    }
    if (message.startsWith('Cannot delete:')) {
      return res.status(409).json({ error: message });
    }
    return res.status(400).json({ error: message });
  }
});

router.get('/inventory-templates', async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await listPlatformInventoryTemplates());
  } catch (e) {
    console.error('GET /platform/inventory-templates', e);
    return res.status(500).json({ error: 'Failed to list platform inventory templates' });
  }
});

router.post('/inventory-templates', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      status?: string;
      isRentable?: boolean;
      defaultPayment?: Record<string, unknown> | null;
      customFields?: unknown[];
    };
    if (!body.name?.trim()) return res.status(400).json({ error: 'name is required' });
    const created = await createPlatformInventoryTemplate(
      {
        name: body.name.trim(),
        status: body.status,
        is_rentable: body.isRentable,
        default_payment: body.defaultPayment ?? null,
        customFields: body.customFields,
      },
      req.platform.appUserId,
    );
    return res.status(201).json(created);
  } catch (e) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Create failed' });
  }
});

router.patch('/inventory-templates/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      status?: string;
      isRentable?: boolean;
      defaultPayment?: Record<string, unknown> | null;
      customFields?: unknown[];
    };
    const updated = await updatePlatformInventoryTemplate(String(req.params.id), body, req.platform.appUserId);
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    return res.status(message === 'Inventory template not found' ? 404 : 400).json({ error: message });
  }
});

router.get('/task-templates', async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await listPlatformTaskTemplates());
  } catch (e) {
    console.error('GET /platform/task-templates', e);
    return res.status(500).json({ error: 'Failed to list platform task templates' });
  }
});

router.post('/task-templates', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      description?: string | null;
      status?: string | null;
      type?: string;
      completion?: Record<string, unknown> | null;
      customFields?: unknown[];
      defaultPayment?: Record<string, unknown> | null;
      templateItems?: Array<{ item_type: string; status?: string }>;
    };
    if (!body.name?.trim()) return res.status(400).json({ error: 'name is required' });
    const created = await createPlatformTaskTemplate(
      {
        name: body.name.trim(),
        description: body.description ?? null,
        status: body.status,
        type: body.type,
        completion: body.completion ?? null,
        customFields: body.customFields,
        defaultPayment: body.defaultPayment ?? null,
        templateItems: body.templateItems,
      },
      req.platform.appUserId,
    );
    return res.status(201).json(created);
  } catch (e) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Create failed' });
  }
});

router.patch('/task-templates/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      description?: string | null;
      status?: string | null;
      type?: string;
      completion?: Record<string, unknown> | null;
      customFields?: unknown[];
      defaultPayment?: Record<string, unknown> | null;
      templateItems?: Array<{ item_type: string; status?: string }>;
    };
    const updated = await updatePlatformTaskTemplate(Number(req.params.id), body, req.platform.appUserId);
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    return res.status(message === 'Task template not found' ? 404 : 400).json({ error: message });
  }
});

router.get('/information-library', async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await listPlatformLibrary('information'));
  } catch (e) {
    console.error('GET /platform/information-library', e);
    return res.status(500).json({ error: 'Failed to list platform information library' });
  }
});

router.post('/information-library', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as { name?: string; details?: string | null; status?: 'start' | 'pause' | 'stop' };
    if (!body.name?.trim()) return res.status(400).json({ error: 'name is required' });
    return res
      .status(201)
      .json(await createPlatformLibrary('information', { name: body.name.trim(), details: body.details, status: body.status }, req.platform.appUserId));
  } catch (e) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Create failed' });
  }
});

router.patch('/information-library/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as { name?: string; details?: string | null; status?: 'start' | 'pause' | 'stop' };
    return res
      .status(200)
      .json(await updatePlatformLibrary('information', BigInt(String(req.params.id)), body, req.platform.appUserId));
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    return res.status(message === 'Library item not found' ? 404 : 400).json({ error: message });
  }
});

router.get('/training-library', async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await listPlatformLibrary('training'));
  } catch (e) {
    console.error('GET /platform/training-library', e);
    return res.status(500).json({ error: 'Failed to list platform training library' });
  }
});

router.get('/role-templates', async (_req: Request, res: Response) => {
  try {
    return res.status(200).json(await listPlatformRoleTemplates());
  } catch (e) {
    console.error('GET /platform/role-templates', e);
    return res.status(500).json({ error: 'Failed to list platform role templates' });
  }
});

router.post('/role-templates', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      details?: string | null;
      status?: 'start' | 'pause' | 'stop';
      documentIds?: string[];
      trainingIds?: string[];
      otherTags?: string[];
    };
    if (!body.name?.trim()) return res.status(400).json({ error: 'name is required' });
    return res.status(201).json(
      await createPlatformRoleTemplate(
        {
          name: body.name.trim(),
          details: body.details ?? null,
          status: body.status ?? 'start',
          documentIds: Array.isArray(body.documentIds) ? body.documentIds : [],
          trainingIds: Array.isArray(body.trainingIds) ? body.trainingIds : [],
          otherTags: Array.isArray(body.otherTags) ? body.otherTags : [],
        },
        req.platform.appUserId,
      ),
    );
  } catch (e) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Create failed' });
  }
});

router.patch('/role-templates/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as {
      name?: string;
      details?: string | null;
      status?: 'start' | 'pause' | 'stop';
      documentIds?: string[];
      trainingIds?: string[];
      otherTags?: string[];
    };
    return res.status(200).json(
      await updatePlatformRoleTemplate(
        String(req.params.id),
        {
          ...(body.name !== undefined ? { name: body.name.trim() } : {}),
          ...(body.details !== undefined ? { details: body.details } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(body.documentIds !== undefined ? { documentIds: body.documentIds } : {}),
          ...(body.trainingIds !== undefined ? { trainingIds: body.trainingIds } : {}),
          ...(body.otherTags !== undefined ? { otherTags: body.otherTags } : {}),
        },
        req.platform.appUserId,
      ),
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    return res.status(message === 'Role template not found' ? 404 : 400).json({ error: message });
  }
});

router.post('/training-library', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as { name?: string; details?: string | null; status?: 'start' | 'pause' | 'stop' };
    if (!body.name?.trim()) return res.status(400).json({ error: 'name is required' });
    return res
      .status(201)
      .json(await createPlatformLibrary('training', { name: body.name.trim(), details: body.details, status: body.status }, req.platform.appUserId));
  } catch (e) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Create failed' });
  }
});

router.patch('/training-library/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as { name?: string; details?: string | null; status?: 'start' | 'pause' | 'stop' };
    return res
      .status(200)
      .json(await updatePlatformLibrary('training', BigInt(String(req.params.id)), body, req.platform.appUserId));
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    return res.status(message === 'Library item not found' ? 404 : 400).json({ error: message });
  }
});

router.patch('/companies/:id/registration', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const companyId = String(req.params.id);
    const body = req.body as { registration_approval_status?: string };
    if (!body.registration_approval_status || typeof body.registration_approval_status !== 'string') {
      return res.status(400).json({ error: 'registration_approval_status is required' });
    }
    const updated = await updateCompanyRegistrationApproval(
      companyId,
      {
        registration_approval_status: body.registration_approval_status as 'pending_review' | 'approved' | 'rejected',
      },
      req.platform.appUserId,
    );
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    if (message === 'Company not found') {
      return res.status(404).json({ error: message });
    }
    if (message === 'Invalid registration_approval_status') {
      return res.status(400).json({ error: message });
    }
    console.error('PATCH /platform/companies/:id/registration', e);
    return res.status(500).json({ error: 'Failed to update registration approval' });
  }
});

router.patch('/companies/:id/billing', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const companyId = String(req.params.id);
    const body = req.body as {
      billing_status?: string;
      subscription_current_period_end?: string | null;
      subscription_grace_until?: string | null;
      access_override_note?: string | null;
    };
    const updated = await updateCompanyBilling(
      companyId,
      {
        billing_status: body.billing_status as 'unpaid' | 'active' | 'suspended' | 'canceled' | undefined,
        subscription_current_period_end: body.subscription_current_period_end,
        subscription_grace_until: body.subscription_grace_until,
        access_override_note: body.access_override_note,
      },
      req.platform.appUserId,
    );
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    if (message === 'Company not found') {
      return res.status(404).json({ error: message });
    }
    if (
      message === 'Invalid billing_status' ||
      message === 'Invalid date' ||
      message === 'No billing fields to update'
    ) {
      return res.status(400).json({ error: message });
    }
    console.error('PATCH /platform/companies/:id/billing', e);
    return res.status(500).json({ error: 'Failed to update billing' });
  }
});

router.patch('/companies/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const companyId = String(req.params.id);
    const body = req.body as { business_type?: string | null };
    if (body.business_type === undefined) {
      return res.status(400).json({ error: 'business_type is required (use null to clear)' });
    }
    const updated = await updateCompanyProfileForPlatform(companyId, { business_type: body.business_type }, req.platform.appUserId);
    return res.status(200).json(updated);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Update failed';
    if (message === 'Company not found') {
      return res.status(404).json({ error: message });
    }
    console.error('PATCH /platform/companies/:id', e);
    return res.status(500).json({ error: 'Failed to update company' });
  }
});

router.delete('/companies/:id', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const companyId = String(req.params.id);
    const deleted = await deleteCompanyForPlatform(companyId, req.platform.appUserId);
    return res.status(200).json(deleted);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Delete failed';
    if (message === 'Company not found') {
      return res.status(404).json({ error: message });
    }
    console.error('DELETE /platform/companies/:id', e);
    return res.status(500).json({ error: 'Failed to delete company' });
  }
});

router.get('/audit', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  try {
    const take = Math.min(Number(req.query.take) || 50, 200);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const result = await listPlatformAudit({ take, skip });
    return res.status(200).json(result);
  } catch (e) {
    console.error('GET /platform/audit', e);
    return res.status(500).json({ error: 'Failed to list audit log' });
  }
});

router.get('/workers/pool', async (req: Request, res: Response) => {
  try {
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const result = await listWorkerPoolForPlatform({ take, skip });
    return res.status(200).json(result);
  } catch (e) {
    console.error('GET /platform/workers/pool', e);
    return res.status(500).json({ error: 'Failed to list worker pool' });
  }
});

router.post('/workers/pool', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const body = req.body as { email?: string; firstName?: string; lastName?: string };
    if (!body.email || !body.firstName || !body.lastName) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const profile = await createPlatformWorker({
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      actorUserId: req.platform.appUserId,
    });
    return res.status(201).json(profile);
  } catch (e) {
    console.error('POST /platform/workers/pool', e);
    const message = e instanceof Error ? e.message : 'Failed to create worker';
    return res.status(400).json({ error: message });
  }
});

router.patch(
  '/workers/:userId/visibility',
  requirePlatformSuperAdmin,
  async (req: Request, res: Response) => {
    if (!req.platform) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
      const userId = BigInt(String(req.params.userId));
      const body = req.body as { visible_to_employers?: boolean };
      if (typeof body.visible_to_employers !== 'boolean') {
        return res.status(400).json({ error: 'visible_to_employers boolean required' });
      }
      const profile = await setWorkerVisibilityForPlatform(
        userId,
        body.visible_to_employers,
        req.platform.appUserId,
      );
      return res.status(200).json(profile);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Update failed';
      if (message === 'User not found') {
        return res.status(404).json({ error: message });
      }
      console.error('PATCH /platform/workers/:userId/visibility', e);
      return res.status(500).json({ error: 'Failed to update worker visibility' });
    }
  },
);

router.delete('/users/:userId', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const userId = BigInt(String(req.params.userId));
    const result = await deleteUserAccountForPlatform(userId, req.platform.appUserId);
    return res.status(200).json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Delete failed';
    if (
      message === 'User not found' ||
      message === 'Cannot delete your own account' ||
      message === 'Cannot delete platform staff account'
    ) {
      return res.status(400).json({ error: message });
    }
    console.error('DELETE /platform/users/:userId', e);
    return res.status(500).json({ error: 'Failed to delete account' });
  }
});

/** Ban: remove user + Supabase auth and block their email from registering again. */
router.post('/users/:userId/ban', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const userId = BigInt(String(req.params.userId));
    const body = req.body as { reason?: string | null };
    const result = await banUserAccountForPlatform(userId, req.platform.appUserId, body.reason);
    return res.status(200).json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Ban failed';
    if (
      message === 'User not found' ||
      message === 'Cannot ban your own account' ||
      message === 'Cannot ban platform staff account' ||
      message === 'User has no email; ban by email is not possible'
    ) {
      return res.status(400).json({ error: message });
    }
    console.error('POST /platform/users/:userId/ban', e);
    return res.status(500).json({ error: 'Failed to ban account' });
  }
});

/** WhiteFleet global announcements (all app users). */
router.get('/operations-posts', async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const take = Math.min(Number(req.query.take) || 50, 100);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const result = await listGlobalOperationsPostsForPlatform({ take, skip });
    return res.status(200).json({ success: true, ...result });
  } catch (e) {
    console.error('GET /platform/operations-posts', e);
    return res.status(500).json({ error: 'Failed to list global posts' });
  }
});

router.post('/operations-posts', async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const body = req.body as { title?: string; body?: string; category?: string };
    const data = await createGlobalOperationsPost({
      authorUserId: req.platform.appUserId,
      title: String(body.title ?? ''),
      body: String(body.body ?? ''),
      category: body.category,
    });
    return res.status(201).json({ success: true, data });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Create failed';
    return res.status(400).json({ error: message });
  }
});

// ─── Wallet document verification (manual exception desk, V1) ──────────────────

/** Queue of worker Wallet documents awaiting WhiteFleet review. */
router.get('/wallet-verifications', requirePlatformSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const items = await listPendingWalletVerifications();
    return res.status(200).json({ items });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load verifications';
    return res.status(400).json({ error: message });
  }
});

/** Set the trust level of a Wallet document (verified | rejected). */
router.patch('/wallet-verifications/:walletDocumentId', requirePlatformSuperAdmin, async (req: Request, res: Response) => {
  if (!req.platform) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const body = req.body as { status?: string; notes?: string };
    if (body.status !== 'verified' && body.status !== 'rejected') {
      return res.status(400).json({ error: "status must be 'verified' or 'rejected'" });
    }
    const result = await reviewWalletDocument(
      String(req.params.walletDocumentId),
      body.status,
      body.notes ?? null,
      String(req.platform.appUserId),
    );
    return res.status(200).json(result);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Review failed';
    const status = message === 'Document not found.' ? 404 : 400;
    return res.status(status).json({ error: message });
  }
});

export const platformRouter = router;
