/**
 * Worker Wallet — service layer (all I/O; the controller stays thin).
 *
 * Model: "own it · grant it · read through it."
 *  - The worker owns documents (`wallet_documents`) and financials
 *    (`users_bank_details` / `users_tax_information`) once, globally.
 *  - A `wallet_grants` row (append-only) authorises a company to read a purpose.
 *  - A company read returns the worker's LIVE values only while an active grant
 *    exists. No snapshots, no per-company copies.
 */
import { prismaClient } from '../../prisma/client';
import { supabaseAdmin } from '../../supabase/admin';
import {
  PAYROLL_PROMPT_COPY_VERSION,
  WALLET_CATEGORY_ICON,
  WALLET_CATEGORY_IDS,
  WALLET_CATEGORY_LABELS,
  isWalletCategoryId,
  parseCatalogueFields,
  pickSchemaValues,
  resolvePrimaryValue,
  validateValues,
  type CatalogueField,
  type WalletCategoryId,
} from './wallet.catalogue';

const BUCKET = 'worker-documents';

export type GrantEvidence = {
  ip?: string | null;
  userAgent?: string | null;
  promptCopyVersion?: string | null;
};

/** Map a Supabase auth id to the global `users.id`, or throw. */
async function requireWorkerUserId(uid: string): Promise<bigint> {
  const user = await prismaClient.users.findFirst({
    where: { supabase_auth_id: uid },
    select: { id: true },
  });
  if (!user) throw new Error('Complete your profile in the app first.');
  return user.id;
}

/* ── Catalogue ─────────────────────────────────────────────────────────────── */

export async function getDocumentCatalogue() {
  const rows = await prismaClient.document_library.findMany({
    where: { wallet_eligible: true, global: true },
    orderBy: [{ wallet_category: 'asc' }, { name: 'asc' }],
  });

  const catalogue = rows
    .filter((r) => isWalletCategoryId(r.wallet_category))
    .map((r) => {
      const category = r.wallet_category as WalletCategoryId;
      return {
        id: String(r.id),
        category,
        name: r.name ?? 'Document',
        description: r.details ?? '',
        icon: WALLET_CATEGORY_ICON[category],
        fields: parseCatalogueFields(r.wallet_fields),
        requiresUpload: r.file ?? false,
      };
    });

  // Only surface categories that actually have entries, in canonical order.
  const present = new Set(catalogue.map((c) => c.category));
  const categories = WALLET_CATEGORY_IDS.filter((id) => present.has(id)).map((id) => ({
    id,
    label: WALLET_CATEGORY_LABELS[id],
  }));

  // Version bumps when the catalogue changes (count + newest update time).
  const newest = rows.reduce((max, r) => {
    const t = (r.updated_at ?? r.created_at)?.getTime() ?? 0;
    return t > max ? t : max;
  }, 0);
  const version = `v${rows.length}-${newest}`;

  return { version, categories, catalogue };
}

/** Fetch one catalogue entry (must be wallet-eligible) or throw. */
async function requireCatalogueEntry(documentLibraryId: bigint) {
  const row = await prismaClient.document_library.findFirst({
    where: { id: documentLibraryId, wallet_eligible: true, global: true },
  });
  if (!row) throw new Error('Unknown wallet document type.');
  const category = isWalletCategoryId(row.wallet_category)
    ? (row.wallet_category as WalletCategoryId)
    : null;
  return {
    row,
    category,
    fields: parseCatalogueFields(row.wallet_fields),
    requiresUpload: row.file ?? false,
  };
}

/* ── Owned documents ───────────────────────────────────────────────────────── */

type WalletDocumentDTO = {
  id: string;
  documentLibraryId: string;
  category: string | null;
  name: string | null;
  icon: string | null;
  primaryValue: string | null;
  values: Record<string, string>;
  uploadName: string | null;
  uploadUrl: string | null;
  verificationStatus: string;
  verifiedAt: string | null;
  addedAt: string;
  updatedAt: string;
};

function publicUrl(storageKey: string | null): string | null {
  if (!storageKey) return null;
  return supabaseAdmin.storage.from(BUCKET).getPublicUrl(storageKey).data.publicUrl;
}

function toWalletDocumentDTO(row: {
  id: bigint;
  document_library_id: bigint;
  category: string | null;
  name: string | null;
  icon: string | null;
  primary_value: string | null;
  values: unknown;
  upload_storage_key: string | null;
  upload_name: string | null;
  verification_status: string;
  verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}): WalletDocumentDTO {
  return {
    id: String(row.id),
    documentLibraryId: String(row.document_library_id),
    category: row.category,
    name: row.name,
    icon: row.icon,
    primaryValue: row.primary_value,
    values: (row.values && typeof row.values === 'object' ? row.values : {}) as Record<string, string>,
    uploadName: row.upload_name,
    uploadUrl: publicUrl(row.upload_storage_key),
    verificationStatus: row.verification_status,
    verifiedAt: row.verified_at?.toISOString() ?? null,
    addedAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listWalletDocuments(uid: string): Promise<WalletDocumentDTO[]> {
  const userId = await requireWorkerUserId(uid);
  const rows = await prismaClient.wallet_documents.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
  });
  return rows.map(toWalletDocumentDTO);
}

export type AddWalletDocumentInput = {
  documentLibraryId: string;
  values: Record<string, unknown>;
  upload?: { base64Data: string; mimeType: string; fileName: string } | null;
};

async function uploadWalletFile(
  userId: bigint,
  docLibId: bigint,
  upload: { base64Data: string; mimeType: string; fileName: string },
): Promise<{ key: string; name: string }> {
  const raw = upload.base64Data.includes(',') ? upload.base64Data.split(',')[1] : upload.base64Data;
  const buffer = Buffer.from(raw, 'base64');
  const mime = upload.mimeType || 'application/octet-stream';
  const ext = mime.includes('png')
    ? 'png'
    : mime.includes('jpg') || mime.includes('jpeg')
      ? 'jpg'
      : mime.includes('pdf')
        ? 'pdf'
        : mime.includes('webp')
          ? 'webp'
          : 'bin';
  const safeName = (upload.fileName || 'document').replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `user/${userId}/wallet/doc-${docLibId}/${Date.now()}_${safeName}.${ext}`;

  // Ensure the bucket exists (created on first ever upload across the app).
  const { data: buckets } = await supabaseAdmin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    await supabaseAdmin.storage.createBucket(BUCKET, {
      public: true,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
      fileSizeLimit: 10 * 1024 * 1024,
    });
  }

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(objectPath, buffer, { contentType: mime, upsert: true });
  if (error) throw new Error(`File storage failed: ${error.message}`);

  return { key: objectPath, name: upload.fileName || `document.${ext}` };
}

export async function addWalletDocument(
  uid: string,
  input: AddWalletDocumentInput,
): Promise<WalletDocumentDTO> {
  const userId = await requireWorkerUserId(uid);
  const docLibId = BigInt(String(input.documentLibraryId ?? '0'));
  if (docLibId <= 0n) throw new Error('documentLibraryId is required.');

  const entry = await requireCatalogueEntry(docLibId);
  const values = pickSchemaValues(entry.fields, input.values ?? {});

  const { ok, missing } = validateValues(entry.fields, values);
  if (!ok) throw new Error(`Please fill: ${missing.join(', ')}`);
  if (entry.requiresUpload && !input.upload) throw new Error('A file upload is required for this document.');

  let uploadKey: string | null = null;
  let uploadName: string | null = null;
  if (input.upload) {
    const stored = await uploadWalletFile(userId, docLibId, input.upload);
    uploadKey = stored.key;
    uploadName = stored.name;
  }

  const icon = entry.category ? WALLET_CATEGORY_ICON[entry.category] : null;
  const created = await prismaClient.wallet_documents.create({
    data: {
      user_id: userId,
      document_library_id: docLibId,
      category: entry.category,
      name: entry.row.name ?? 'Document',
      icon,
      primary_value: resolvePrimaryValue(entry.fields, values),
      values,
      upload_storage_key: uploadKey,
      upload_name: uploadName,
    },
  });
  return toWalletDocumentDTO(created);
}

export async function removeWalletDocument(uid: string, id: string): Promise<void> {
  const userId = await requireWorkerUserId(uid);
  const docId = BigInt(String(id));
  const doc = await prismaClient.wallet_documents.findFirst({
    where: { id: docId, user_id: userId },
    select: { id: true },
  });
  if (!doc) throw new Error('Document not found.');

  // Revoke any active grants that shared this specific document, then delete.
  await prismaClient.wallet_grants.updateMany({
    where: { user_id: userId, purpose: 'document', ref_id: docId, revoked_at: null },
    data: { revoked_at: new Date() },
  });
  await prismaClient.wallet_documents.delete({ where: { id: docId } });
}

/* ── Grants ────────────────────────────────────────────────────────────────── */

type GrantDTO = {
  id: string;
  companyId: string;
  companyName: string | null;
  purpose: string;
  refId: string | null;
  grantedAt: string;
};

export async function listActiveGrants(uid: string): Promise<GrantDTO[]> {
  const userId = await requireWorkerUserId(uid);
  const rows = await prismaClient.wallet_grants.findMany({
    where: { user_id: userId, revoked_at: null },
    orderBy: { granted_at: 'desc' },
    include: { companies: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: String(r.id),
    companyId: r.company_id,
    companyName: r.companies?.name ?? null,
    purpose: r.purpose,
    refId: r.ref_id != null ? String(r.ref_id) : null,
    grantedAt: r.granted_at.toISOString(),
  }));
}

/** A worker may only grant to a company they are an active member of. */
async function requireActiveMembership(userId: bigint, companyId: string): Promise<void> {
  const membership = await prismaClient.user_company_memberships.findFirst({
    where: { user_id: userId, company_id: companyId, status: 'active' },
    select: { id: true },
  });
  if (!membership) throw new Error('You are not an active member of this company.');
}

async function grant(
  userId: bigint,
  companyId: string,
  purpose: 'payroll' | 'document',
  refId: bigint | null,
  evidence: GrantEvidence,
): Promise<GrantDTO> {
  await requireActiveMembership(userId, companyId);

  // Dedupe: if an identical active grant exists, return it unchanged.
  const existing = await prismaClient.wallet_grants.findFirst({
    where: { user_id: userId, company_id: companyId, purpose, ref_id: refId, revoked_at: null },
    include: { companies: { select: { name: true } } },
  });
  const row =
    existing ??
    (await prismaClient.wallet_grants.create({
      data: {
        user_id: userId,
        company_id: companyId,
        purpose,
        ref_id: refId,
        prompt_copy_version: evidence.promptCopyVersion ?? PAYROLL_PROMPT_COPY_VERSION,
        granted_ip: evidence.ip ?? null,
        granted_user_agent: evidence.userAgent ?? null,
      },
      include: { companies: { select: { name: true } } },
    }));

  return {
    id: String(row.id),
    companyId: row.company_id,
    companyName: row.companies?.name ?? null,
    purpose: row.purpose,
    refId: row.ref_id != null ? String(row.ref_id) : null,
    grantedAt: row.granted_at.toISOString(),
  };
}

async function revoke(
  userId: bigint,
  companyId: string,
  purpose: 'payroll' | 'document',
  refId: bigint | null,
): Promise<void> {
  await prismaClient.wallet_grants.updateMany({
    where: { user_id: userId, company_id: companyId, purpose, ref_id: refId, revoked_at: null },
    data: { revoked_at: new Date() },
  });
}

export async function grantPayroll(uid: string, companyId: string, evidence: GrantEvidence) {
  const userId = await requireWorkerUserId(uid);
  return grant(userId, companyId, 'payroll', null, evidence);
}

export async function revokePayroll(uid: string, companyId: string) {
  const userId = await requireWorkerUserId(uid);
  await revoke(userId, companyId, 'payroll', null);
}

export async function grantDocument(
  uid: string,
  walletDocumentId: string,
  companyId: string,
  evidence: GrantEvidence,
) {
  const userId = await requireWorkerUserId(uid);
  const refId = BigInt(String(walletDocumentId));
  const owned = await prismaClient.wallet_documents.findFirst({
    where: { id: refId, user_id: userId },
    select: { id: true },
  });
  if (!owned) throw new Error('Document not found.');
  return grant(userId, companyId, 'document', refId, evidence);
}

export async function revokeDocument(uid: string, walletDocumentId: string, companyId: string) {
  const userId = await requireWorkerUserId(uid);
  await revoke(userId, companyId, 'document', BigInt(String(walletDocumentId)));
}

/* ── Company read-through (grant-gated) ────────────────────────────────────── */

/**
 * The ONLY path by which a company sees a worker's financials: returns the LIVE
 * bank/tax/super only while an active payroll grant exists for (worker, company).
 */
export async function getSharedPayrollForCompany(companyId: string, workerUserId: bigint) {
  const activeGrant = await prismaClient.wallet_grants.findFirst({
    where: { user_id: workerUserId, company_id: companyId, purpose: 'payroll', revoked_at: null },
    select: { granted_at: true },
  });
  if (!activeGrant) return { shared: false as const };

  const [bank, tax] = await Promise.all([
    prismaClient.users_bank_details.findFirst({ where: { user_id: workerUserId }, orderBy: { id: 'desc' } }),
    prismaClient.users_tax_information.findFirst({ where: { user_id: workerUserId }, orderBy: { id: 'desc' } }),
  ]);

  return {
    shared: true as const,
    grantedAt: activeGrant.granted_at.toISOString(),
    bank: {
      accountName: bank?.account_name ?? '',
      bsb: bank?.bsb ?? '',
      accountNumber: bank?.account_number ?? '',
      bankName: bank?.bank_name ?? '',
    },
    tax: { tfn: tax?.tfn ?? '', abn: tax?.fund_abn ?? '' },
    superDetails: {
      fundName: tax?.fund_name ?? '',
      memberNumber: tax?.member_number ?? '',
      usi: tax?.usi ?? '',
    },
  };
}

/**
 * Company read of the Wallet documents a worker has actively shared with it.
 * Grant-gated (purpose='document'); returns the LIVE documents + verification badge.
 */
export async function getSharedDocumentsForCompany(companyId: string, workerUserId: bigint) {
  const grants = await prismaClient.wallet_grants.findMany({
    where: { user_id: workerUserId, company_id: companyId, purpose: 'document', revoked_at: null },
    orderBy: { granted_at: 'desc' },
  });
  if (grants.length === 0) return [];

  const refIds = grants
    .map((g) => g.ref_id)
    .filter((id): id is bigint => id != null);
  if (refIds.length === 0) return [];

  const docs = await prismaClient.wallet_documents.findMany({
    where: { id: { in: refIds }, user_id: workerUserId },
  });
  const grantedAtByDoc = new Map<string, Date>();
  for (const g of grants) {
    if (g.ref_id != null) grantedAtByDoc.set(String(g.ref_id), g.granted_at);
  }

  return docs.map((d) => ({
    ...toWalletDocumentDTO(d),
    grantedAt: grantedAtByDoc.get(String(d.id))?.toISOString() ?? null,
  }));
}

export type WalletMatch = {
  /** The worker owns a Wallet doc of this canonical type (whether or not shared). */
  candidate: { walletDocumentId: string; verificationStatus: string; name: string | null } | null;
  /** The worker has actively shared a matching Wallet doc with this company. */
  shared: { walletDocumentId: string; verificationStatus: string; grantedAt: string } | null;
};

/**
 * For the compliance bridge: given the canonical document type ids a company
 * requires, report which the worker can satisfy from their Wallet and which are
 * already shared with this company. Keyed by canonical id (as string).
 */
export async function getWalletMatchInfoForWorker(
  userId: bigint,
  companyId: string,
  canonicalIds: bigint[],
): Promise<Map<string, WalletMatch>> {
  const out = new Map<string, WalletMatch>();
  if (canonicalIds.length === 0) return out;

  const owned = await prismaClient.wallet_documents.findMany({
    where: { user_id: userId, document_library_id: { in: canonicalIds } },
    orderBy: { created_at: 'desc' },
  });
  if (owned.length === 0) return out;

  // Prefer a verified doc as the candidate for each canonical type.
  const candidateByCanonical = new Map<string, (typeof owned)[number]>();
  for (const d of owned) {
    const key = String(d.document_library_id);
    const cur = candidateByCanonical.get(key);
    if (!cur || (cur.verification_status !== 'verified' && d.verification_status === 'verified')) {
      candidateByCanonical.set(key, d);
    }
  }

  const ownedIds = owned.map((d) => d.id);
  const grants = await prismaClient.wallet_grants.findMany({
    where: {
      user_id: userId,
      company_id: companyId,
      purpose: 'document',
      revoked_at: null,
      ref_id: { in: ownedIds },
    },
  });
  const docById = new Map(owned.map((d) => [String(d.id), d]));
  const sharedByCanonical = new Map<string, { doc: (typeof owned)[number]; grantedAt: Date }>();
  for (const g of grants) {
    if (g.ref_id == null) continue;
    const doc = docById.get(String(g.ref_id));
    if (doc) sharedByCanonical.set(String(doc.document_library_id), { doc, grantedAt: g.granted_at });
  }

  for (const [canonical, doc] of candidateByCanonical) {
    const shared = sharedByCanonical.get(canonical);
    out.set(canonical, {
      candidate: { walletDocumentId: String(doc.id), verificationStatus: doc.verification_status, name: doc.name },
      shared: shared
        ? {
            walletDocumentId: String(shared.doc.id),
            verificationStatus: shared.doc.verification_status,
            grantedAt: shared.grantedAt.toISOString(),
          }
        : null,
    });
  }
  return out;
}

/* ── Platform verification (manual, V1) ────────────────────────────────────── */

/** Documents awaiting WhiteFleet review (the human exception desk). */
export async function listPendingWalletVerifications() {
  const rows = await prismaClient.wallet_documents.findMany({
    where: { verification_status: { in: ['pending', 'needs_review'] } },
    orderBy: { created_at: 'asc' },
    include: { users: { select: { first_name: true, last_name: true, email: true } } },
  });
  return rows.map((r) => ({
    ...toWalletDocumentDTO(r),
    worker: {
      name: `${r.users?.first_name ?? ''} ${r.users?.last_name ?? ''}`.trim() || (r.users?.email ?? null),
      email: r.users?.email ?? null,
    },
  }));
}

/** Platform staff sets the trust level of a Wallet document. */
export async function reviewWalletDocument(
  walletDocumentId: string,
  status: 'verified' | 'rejected',
  notes: string | null,
  staffId: string,
) {
  const id = BigInt(String(walletDocumentId));
  const exists = await prismaClient.wallet_documents.findFirst({ where: { id }, select: { id: true } });
  if (!exists) throw new Error('Document not found.');
  await prismaClient.wallet_documents.update({
    where: { id },
    data: {
      verification_status: status,
      verification_method: 'human',
      verification_notes: notes,
      verified_at: new Date(),
      verified_by: staffId,
      updated_at: new Date(),
    },
  });
  return { id: String(id), verificationStatus: status };
}

export { PAYROLL_PROMPT_COPY_VERSION };
export type { CatalogueField };
