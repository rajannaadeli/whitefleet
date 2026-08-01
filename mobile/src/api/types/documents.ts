/**
 * GET /api/auth/my-documents?companyId=
 * Source of truth: server/src/modules/auth/auth.controller.ts (route ~L554).
 * Returns the worker's role-required documents + their submission/status.
 */
export type DocumentStatus =
  | 'missing'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'expiring';

export interface DocumentSubmission {
  id: string;
  status: string;
  uploadedAt: string | null; // ISO
  expiryDate: string | null; // ISO
  frontImage: string | null;
  backImage: string | null;
  filePath: string | null;
  images: string[];
}

import type { VerificationStatus } from './wallet';

/**
 * The Wallet↔compliance bridge (server enriches each my-documents item):
 *   - candidate: the worker owns a matching wallet doc, not yet shared here.
 *   - shared: a matching wallet doc is already shared with this company.
 */
export interface WalletMatch {
  candidate: { walletDocumentId: string; verificationStatus: VerificationStatus; name: string | null } | null;
  shared: { walletDocumentId: string; verificationStatus: VerificationStatus; grantedAt: string } | null;
}

export interface WorkerDocument {
  documentLibraryId: string;
  name: string;
  details: string;
  type: string;
  requiredByRole: string;
  expiryRequired: boolean;
  required: boolean;
  frontside: boolean;
  backside: boolean;
  autoApprove: boolean;
  displayStatus: DocumentStatus;
  submission: DocumentSubmission | null;
  walletMatch?: WalletMatch | null;
  /** true → canonical type, satisfy via the wallet; false → custom, upload directly. */
  walletEligible?: boolean;
}

export interface UploadMyDocumentInput {
  documentLibraryId: string;
  base64Data: string;
  mimeType: string;
  fileName: string;
  side?: 'front' | 'back' | 'file';
  expiryDate?: string;
}
