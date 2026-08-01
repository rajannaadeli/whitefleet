import type { ApiClient } from '@/lib/api-client';

// ─── Library Templates ────────────────────────────────────────────────────────
export interface RoleTemplate { id: string; name: string; description?: string | null; created_at?: string; updated_at?: string; }
export interface TaskTemplate { id: string; name: string; description?: string | null; status?: string; type?: string; created_at?: string; updated_at?: string; }
export interface InventoryTemplate { id: string; name: string; description?: string | null; unit?: string; quantity?: number; created_at?: string; updated_at?: string; }

export function fetchRoleTemplates(api: ApiClient) {
  return api.get<{ items: RoleTemplate[] }>('/api/platform/role-templates');
}
export function createRoleTemplate(api: ApiClient, body: Partial<RoleTemplate>) {
  return api.post<RoleTemplate>('/api/platform/role-templates', body);
}
export function updateRoleTemplate(api: ApiClient, id: string, body: Partial<RoleTemplate>) {
  return api.patch<RoleTemplate>(`/api/platform/role-templates/${id}`, body);
}

export function fetchTaskTemplates(api: ApiClient) {
  return api.get<{ items: TaskTemplate[] }>('/api/platform/task-templates');
}
export function createTaskTemplate(api: ApiClient, body: Partial<TaskTemplate>) {
  return api.post<TaskTemplate>('/api/platform/task-templates', body);
}
export function updateTaskTemplate(api: ApiClient, id: string, body: Partial<TaskTemplate>) {
  return api.patch<TaskTemplate>(`/api/platform/task-templates/${id}`, body);
}

export function fetchInventoryTemplates(api: ApiClient) {
  return api.get<{ items: InventoryTemplate[] }>('/api/platform/inventory-templates');
}
export function createInventoryTemplate(api: ApiClient, body: Partial<InventoryTemplate>) {
  return api.post<InventoryTemplate>('/api/platform/inventory-templates', body);
}
export function updateInventoryTemplate(api: ApiClient, id: string, body: Partial<InventoryTemplate>) {
  return api.patch<InventoryTemplate>(`/api/platform/inventory-templates/${id}`, body);
}

// ─── Posts ────────────────────────────────────────────────────────────────────
export interface PlatformPost {
  id: string;
  title: string;
  body: string;
  category: string;
  authorName?: string;
  createdAt?: string;
  created_at?: string;
}
export function fetchPlatformPosts(api: ApiClient, opts: { take?: number; skip?: number } = {}) {
  const q = new URLSearchParams({ take: String(opts.take ?? 50), skip: String(opts.skip ?? 0) });
  return api.get<{ items: PlatformPost[] }>(`/api/platform/operations-posts?${q}`);
}
export function createPlatformPost(api: ApiClient, body: { title: string; body: string; category: string }) {
  return api.post<PlatformPost>('/api/platform/operations-posts', body);
}

// ─── Audit ────────────────────────────────────────────────────────────────────
export interface AuditEntry {
  id: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  actor_user_id?: string;
  actor?: { email?: string };
  created_at: string;
}
export function fetchAuditLog(api: ApiClient, opts: { take?: number; skip?: number } = {}) {
  const q = new URLSearchParams({ take: String(opts.take ?? 100), skip: String(opts.skip ?? 0) });
  return api.get<{ items: AuditEntry[]; total: number }>(`/api/platform/audit?${q}`);
}

// ─── Commerce ─────────────────────────────────────────────────────────────────
export interface Subscription {
  id: string;
  company_id?: string;
  company_name?: string;
  status?: string;
  plan_tier?: string;
  current_period_end?: string;
  created_at?: string;
}
export interface Package {
  id: string;
  name: string;
  tier?: string;
  price?: number;
  currency?: string;
  created_at?: string;
}
export interface Domain {
  id: string;
  domain: string;
  company_id?: string;
  status?: string;
  created_at?: string;
}
export interface Transaction {
  id: string;
  amount?: number;
  currency?: string;
  status?: string;
  company_id?: string;
  created_at?: string;
}

export function fetchSubscriptions(api: ApiClient) {
  return api.get<{ items: Subscription[] }>('/api/platform/subscriptions');
}
export function fetchPackages(api: ApiClient) {
  return api.get<{ items: Package[] }>('/api/platform/packages');
}
export function fetchDomains(api: ApiClient) {
  return api.get<{ items: Domain[] }>('/api/platform/domains');
}
export function fetchTransactions(api: ApiClient) {
  return api.get<{ items: Transaction[] }>('/api/platform/purchase-transactions');
}
