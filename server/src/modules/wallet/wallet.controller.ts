/**
 * Worker Wallet — HTTP routes (mounted at /api/wallet).
 *
 * Worker endpoints operate on the authenticated worker's own wallet.
 * The single company endpoint (`/shared/:userId/payroll`) is grant-gated and is
 * the only path by which a company sees a worker's financials.
 */
import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { resolveCompanyActorOrSupervisor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';
import * as wallet from './wallet.service';

const router = Router();

function evidenceFrom(req: Request, promptCopyVersion?: unknown) {
  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() || req.ip || null;
  return {
    ip,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    promptCopyVersion: typeof promptCopyVersion === 'string' ? promptCopyVersion : null,
  };
}

/* ── Catalogue ─────────────────────────────────────────────────────────────── */

router.get('/document-catalogue', requireSupabaseAuth, async (_req: Request, res: Response) => {
  try {
    const data = await wallet.getDocumentCatalogue();
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/* ── Owned documents ───────────────────────────────────────────────────────── */

router.get('/documents', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    const data = await wallet.listWalletDocuments(uid);
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.post('/documents', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  const body = req.body as {
    documentLibraryId?: string;
    values?: Record<string, unknown>;
    upload?: { base64Data: string; mimeType: string; fileName: string } | null;
  };
  try {
    const data = await wallet.addWalletDocument(uid, {
      documentLibraryId: String(body.documentLibraryId ?? ''),
      values: body.values ?? {},
      upload: body.upload ?? null,
    });
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.delete('/documents/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    await wallet.removeWalletDocument(uid, String(req.params.id));
    return res.status(200).json({ success: true, data: { removed: true } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/* ── Grants (sharing) ──────────────────────────────────────────────────────── */

router.get('/grants', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    const data = await wallet.listActiveGrants(uid);
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.post('/grants/payroll', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  const body = req.body as { companyId?: string; promptCopyVersion?: string };
  const companyId = String(body.companyId ?? '').trim();
  if (!companyId) return res.status(400).json({ success: false, error: 'companyId is required' });
  try {
    const data = await wallet.grantPayroll(uid, companyId, evidenceFrom(req, body.promptCopyVersion));
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.delete('/grants/payroll/:companyId', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    await wallet.revokePayroll(uid, String(req.params.companyId));
    return res.status(200).json({ success: true, data: { revoked: true } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.post('/grants/document/:walletDocumentId/:companyId', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  const body = req.body as { promptCopyVersion?: string };
  try {
    const data = await wallet.grantDocument(
      uid,
      String(req.params.walletDocumentId),
      String(req.params.companyId),
      evidenceFrom(req, body.promptCopyVersion),
    );
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.delete('/grants/document/:walletDocumentId/:companyId', requireSupabaseAuth, async (req: Request, res: Response) => {
  const uid = req.supabaseAuth?.supabaseUserId;
  if (!uid) return res.status(401).json({ success: false, error: 'Unauthorized' });
  try {
    await wallet.revokeDocument(uid, String(req.params.walletDocumentId), String(req.params.companyId));
    return res.status(200).json({ success: true, data: { revoked: true } });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

/* ── Company read-through (grant-gated) ────────────────────────────────────── */

router.get('/shared/:userId/payroll', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const workerUserId = BigInt(String(req.params.userId));
    const data = await wallet.getSharedPayrollForCompany(actor.companyId, workerUserId);
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

router.get('/shared/:userId/documents', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActorOrSupervisor(req);
    const workerUserId = BigInt(String(req.params.userId));
    const data = await wallet.getSharedDocumentsForCompany(actor.companyId, workerUserId);
    return res.status(200).json({ success: true, data });
  } catch (e) {
    return res.status(400).json({ success: false, error: stringifyError(e) });
  }
});

export const walletController = router;
