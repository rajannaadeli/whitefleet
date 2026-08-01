/**
 * Worker Wallet endpoints. Everything here is worker-OWNED and global, so all
 * calls pass `scoped: false` (do NOT append ?companyId). The compliance bridge
 * (my-documents) stays company-scoped and lives in endpoints/documents.ts.
 */
import { apiRequest } from '@/src/api/client';
import type {
  AddWalletDocumentInput,
  DocumentCatalogue,
  FinancialDetails,
  Grant,
  ProfileDetails,
  UpdateFinancialDetailsInput,
  UpdateProfileInput,
  WalletDocument,
} from '@/src/api/types/wallet';

const NO_SCOPE = { scoped: false } as const;

/* ── Catalogue ─────────────────────────────────────────────────────────────── */
export function getDocumentCatalogue() {
  return apiRequest<DocumentCatalogue>('/api/wallet/document-catalogue', NO_SCOPE);
}

/* ── Owned documents ───────────────────────────────────────────────────────── */
export function getWalletDocuments() {
  return apiRequest<WalletDocument[]>('/api/wallet/documents', NO_SCOPE);
}

export function addWalletDocument(input: AddWalletDocumentInput) {
  return apiRequest<WalletDocument>('/api/wallet/documents', {
    method: 'POST',
    body: input,
    scoped: false,
  });
}

export function removeWalletDocument(id: string) {
  return apiRequest<{ removed: boolean }>(`/api/wallet/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    scoped: false,
  });
}

/* ── Grants (sharing) ──────────────────────────────────────────────────────── */
export function getGrants() {
  return apiRequest<Grant[]>('/api/wallet/grants', NO_SCOPE);
}

export function grantPayroll(companyId: string, promptCopyVersion?: string) {
  return apiRequest<Grant>('/api/wallet/grants/payroll', {
    method: 'POST',
    body: { companyId, promptCopyVersion },
    scoped: false,
  });
}

export function revokePayroll(companyId: string) {
  return apiRequest<{ revoked: boolean }>(
    `/api/wallet/grants/payroll/${encodeURIComponent(companyId)}`,
    { method: 'DELETE', scoped: false },
  );
}

export function grantDocument(walletDocumentId: string, companyId: string, promptCopyVersion?: string) {
  return apiRequest<Grant>(
    `/api/wallet/grants/document/${encodeURIComponent(walletDocumentId)}/${encodeURIComponent(companyId)}`,
    { method: 'POST', body: { promptCopyVersion }, scoped: false },
  );
}

export function revokeDocument(walletDocumentId: string, companyId: string) {
  return apiRequest<{ revoked: boolean }>(
    `/api/wallet/grants/document/${encodeURIComponent(walletDocumentId)}/${encodeURIComponent(companyId)}`,
    { method: 'DELETE', scoped: false },
  );
}

/* ── Owned financial / profile (also worker-global) ────────────────────────── */
export function getFinancialDetails() {
  return apiRequest<FinancialDetails>('/api/auth/employee-financial-details', NO_SCOPE);
}

export function updateFinancialDetails(input: UpdateFinancialDetailsInput) {
  return apiRequest<FinancialDetails>('/api/auth/employee-financial-details', {
    method: 'PATCH',
    body: input,
    scoped: false,
  });
}

export function getProfileDetails() {
  return apiRequest<ProfileDetails>('/api/auth/employee-profile-details', NO_SCOPE);
}

export function updateProfileDetails(input: UpdateProfileInput) {
  return apiRequest<ProfileDetails>('/api/auth/employee-profile-details', {
    method: 'PATCH',
    body: input,
    scoped: false,
  });
}
