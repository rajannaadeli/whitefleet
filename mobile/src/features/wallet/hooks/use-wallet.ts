/**
 * Wallet data hooks. Wallet data is worker-owned and global, so these keys do
 * NOT include companyId. Mutations also invalidate ['my-documents'] (all
 * companies) so the per-company compliance bridge reflects new docs/shares.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as wallet from '@/src/api/endpoints/wallet';
import type {
  AddWalletDocumentInput,
  UpdateFinancialDetailsInput,
  UpdateProfileInput,
} from '@/src/api/types/wallet';

export const walletKeys = {
  catalogue: ['wallet', 'catalogue'] as const,
  documents: ['wallet', 'documents'] as const,
  grants: ['wallet', 'grants'] as const,
  financial: ['wallet', 'financial'] as const,
  profile: ['wallet', 'profile'] as const,
};

/* ── Queries ───────────────────────────────────────────────────────────────── */
export function useDocumentCatalogueQuery() {
  // Admin-curated — rarely changes mid-session.
  return useQuery({ queryKey: walletKeys.catalogue, queryFn: wallet.getDocumentCatalogue, staleTime: 10 * 60 * 1000 });
}
export function useWalletDocumentsQuery() {
  return useQuery({ queryKey: walletKeys.documents, queryFn: wallet.getWalletDocuments });
}
export function useGrantsQuery() {
  return useQuery({ queryKey: walletKeys.grants, queryFn: wallet.getGrants });
}
export function useFinancialDetailsQuery() {
  return useQuery({ queryKey: walletKeys.financial, queryFn: wallet.getFinancialDetails });
}
export function useProfileDetailsQuery() {
  return useQuery({ queryKey: walletKeys.profile, queryFn: wallet.getProfileDetails });
}

/* ── Mutations ─────────────────────────────────────────────────────────────── */
function useInvalidators() {
  const qc = useQueryClient();
  return {
    documents: () => {
      qc.invalidateQueries({ queryKey: walletKeys.documents });
      qc.invalidateQueries({ queryKey: ['my-documents'] });
    },
    grants: () => {
      qc.invalidateQueries({ queryKey: walletKeys.grants });
      qc.invalidateQueries({ queryKey: ['my-documents'] });
    },
  };
}

export function useAddWalletDocument() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (input: AddWalletDocumentInput) => wallet.addWalletDocument(input),
    onSuccess: inv.documents,
  });
}
export function useRemoveWalletDocument() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (id: string) => wallet.removeWalletDocument(id),
    onSuccess: () => { inv.documents(); inv.grants(); },
  });
}
export function useGrantPayroll() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (v: { companyId: string; promptCopyVersion?: string }) => wallet.grantPayroll(v.companyId, v.promptCopyVersion),
    onSuccess: inv.grants,
  });
}
export function useRevokePayroll() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (companyId: string) => wallet.revokePayroll(companyId),
    onSuccess: inv.grants,
  });
}
export function useGrantDocument() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (v: { walletDocumentId: string; companyId: string; promptCopyVersion?: string }) =>
      wallet.grantDocument(v.walletDocumentId, v.companyId, v.promptCopyVersion),
    onSuccess: inv.grants,
  });
}
export function useRevokeDocument() {
  const inv = useInvalidators();
  return useMutation({
    mutationFn: (v: { walletDocumentId: string; companyId: string }) => wallet.revokeDocument(v.walletDocumentId, v.companyId),
    onSuccess: inv.grants,
  });
}
export function useUpdateFinancialDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateFinancialDetailsInput) => wallet.updateFinancialDetails(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.financial }),
  });
}
export function useUpdateProfileDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => wallet.updateProfileDetails(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: walletKeys.profile }),
  });
}
