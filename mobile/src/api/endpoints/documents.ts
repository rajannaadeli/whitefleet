import { apiRequest } from '@/src/api/client';
import type { UploadMyDocumentInput, WorkerDocument } from '@/src/api/types/documents';

/**
 * The worker's role-required documents for the active company (the client
 * appends ?companyId automatically). Returns a bare array.
 */
export function getMyDocuments() {
  return apiRequest<WorkerDocument[]>('/api/auth/my-documents');
}

/**
 * Upload a file against a CUSTOM company-required document (the direct
 * compliance path; canonical docs go through the wallet instead).
 */
export function uploadMyDocument(input: UploadMyDocumentInput) {
  return apiRequest<{ documentId: string; url: string; status: string }>('/api/auth/my-documents/upload', {
    method: 'POST',
    body: { side: 'file', ...input },
  });
}
