import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getMyDocuments, uploadMyDocument } from '@/src/api/endpoints/documents';
import type { UploadMyDocumentInput } from '@/src/api/types/documents';
import { useActiveCompany } from '@/src/providers/active-company';

/** Company-scoped document wallet (key includes companyId — golden pattern). */
export function useMyDocumentsQuery() {
  const { activeCompanyId } = useActiveCompany();
  return useQuery({
    queryKey: ['my-documents', activeCompanyId],
    queryFn: getMyDocuments,
    enabled: !!activeCompanyId,
  });
}

/** Upload a file for a custom company-required document (direct compliance path). */
export function useUploadMyDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UploadMyDocumentInput) => uploadMyDocument(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-documents'] }),
  });
}
