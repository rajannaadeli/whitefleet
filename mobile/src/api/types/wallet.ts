/**
 * Worker Wallet types — derived from the live server DTOs (the source of truth):
 *   server/src/modules/wallet/* and auth employee-profile/financial-details.
 *
 * The wallet is worker-OWNED and global (not company-scoped): catalogue,
 * documents, grants, financial and profile reads must be called with
 * `scoped: false` so the client does NOT append ?companyId. Only the compliance
 * bridge (my-documents) is company-scoped.
 */

export type WalletCategory = 'identity' | 'right-to-work' | 'licences' | 'certifications';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';

/** A field the worker fills when adding a catalogue document. */
export interface CatalogueField {
  key: string;
  label: string;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric';
  autoCapitalize?: 'none' | 'characters' | 'words';
  maxLength?: number;
  required?: boolean;
  type?: 'text' | 'date';
}

export interface CatalogueItem {
  id: string;
  category: WalletCategory;
  name: string;
  description: string;
  icon: string; // Ionicon name
  fields: CatalogueField[];
  requiresUpload: boolean;
}

export interface DocumentCatalogue {
  version: string;
  categories: { id: WalletCategory; label: string }[];
  catalogue: CatalogueItem[];
}

/** A document the worker owns in their wallet. */
export interface WalletDocument {
  id: string;
  documentLibraryId: string;
  category: string | null;
  name: string | null;
  icon: string | null;
  primaryValue: string | null;
  values: Record<string, string>;
  uploadName: string | null;
  uploadUrl: string | null;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  addedAt: string;
  updatedAt: string;
}

export interface AddWalletDocumentInput {
  documentLibraryId: string;
  values: Record<string, string>;
  upload?: { base64Data: string; mimeType: string; fileName: string } | null;
}

/** An active grant authorising a company to read a wallet purpose. */
export interface Grant {
  id: string;
  companyId: string;
  companyName: string | null;
  purpose: 'payroll' | 'document';
  refId: string | null; // wallet_documents.id when purpose === 'document'
  grantedAt: string;
}

/** Worker-owned bank / tax / super (employee-financial-details). */
export interface FinancialDetails {
  bank: { accountName: string; bsb: string; accountNumber: string; bankName: string };
  tax: { tfn: string; verified: boolean; verifiedDate: string | null };
  superDetails: { fundName: string; memberNumber: string; usi: string; verified: boolean };
}

export interface UpdateFinancialDetailsInput {
  bank?: Partial<FinancialDetails['bank']>;
  tax?: { tfn?: string };
  superDetails?: { fundName?: string; memberNumber?: string; usi?: string };
}

/** Worker-owned personal profile (employee-profile-details). */
export interface ProfileDetails {
  userId: number;
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  scopeCompanyId: string | null;
  detail: {
    phoneNumber: string;
    dateOfBirth: string;
    gender: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
  };
}

export type UpdateProfileInput = Partial<{
  firstName: string;
  middleName: string;
  lastName: string;
}> &
  Partial<ProfileDetails['detail']>;

/** Consent-copy versions sent as evidence when sharing (bump when copy changes). */
export const PAYROLL_SHARE_COPY = 'payroll-share/v1';
export const DOC_SHARE_COPY = 'doc-share/v1';
