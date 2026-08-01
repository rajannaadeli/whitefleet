import type { ApiClient } from '@/lib/api-client';
import type {
  Company,
  PaginatedResponse,
  PlatformDocument,
  RegistrationLead,
} from '@/types';

// ─── Companies ────────────────────────────────────────────────────────────────
export interface FetchCompaniesOpts {
  billingStatus?: string;
  excludePendingRegistration?: boolean;
  take?: number;
  skip?: number;
}

export function fetchCompanies(api: ApiClient, opts: FetchCompaniesOpts = {}) {
  const q = new URLSearchParams();
  q.set('take', String(opts.take ?? 500));
  q.set('skip', String(opts.skip ?? 0));
  if (opts.billingStatus) q.set('billing_status', opts.billingStatus);
  if (opts.excludePendingRegistration) q.set('exclude_pending_registration', '1');
  return api.get<PaginatedResponse<Company>>(`/api/platform/companies?${q}`);
}

export function fetchCompany(api: ApiClient, id: string) {
  return api.get<Record<string, unknown>>(`/api/platform/companies/${id}`);
}

export function patchCompanyBilling(
  api: ApiClient,
  id: string,
  body: {
    billing_status?: string;
    subscription_current_period_end?: string | null;
    subscription_grace_until?: string | null;
    access_override_note?: string | null;
  },
) {
  return api.patch<Record<string, unknown>>(`/api/platform/companies/${id}/billing`, body);
}

export function patchCompanyBusinessType(
  api: ApiClient,
  id: string,
  business_type: string | null,
) {
  return api.patch<Record<string, unknown>>(`/api/platform/companies/${id}`, { business_type });
}

export function patchCompanyRegistration(
  api: ApiClient,
  id: string,
  registration_approval_status: string,
) {
  return api.patch<Record<string, unknown>>(`/api/platform/companies/${id}/registration`, {
    registration_approval_status,
  });
}

export function deleteCompany(api: ApiClient, id: string) {
  return api.delete<void>(`/api/platform/companies/${id}`);
}

// ─── Registration Leads ───────────────────────────────────────────────────────
export function fetchRegistrationLeads(api: ApiClient, opts: { take?: number; skip?: number } = {}) {
  const q = new URLSearchParams();
  q.set('take', String(opts.take ?? 100));
  q.set('skip', String(opts.skip ?? 0));
  return api.get<PaginatedResponse<RegistrationLead>>(`/api/platform/registration-leads?${q}`);
}

// ─── Documents ────────────────────────────────────────────────────────────────
export function fetchDocuments(api: ApiClient) {
  return api.get<PlatformDocument[]>('/api/platform/documents');
}

export function fetchDocument(api: ApiClient, id: string) {
  return api.get<PlatformDocument>(`/api/platform/documents/${id}`);
}

export function createDocument(api: ApiClient, body: Partial<PlatformDocument>) {
  return api.post<PlatformDocument>('/api/platform/documents', body);
}

export function updateDocument(api: ApiClient, id: string, body: Partial<PlatformDocument>) {
  return api.patch<PlatformDocument>(`/api/platform/documents/${id}`, body);
}

export function deleteDocument(api: ApiClient, id: string) {
  return api.delete<void>(`/api/platform/documents/${id}`);
}
