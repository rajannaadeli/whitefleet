// ─── Company ──────────────────────────────────────────────────────────────────
export type BillingStatus = 'unpaid' | 'active' | 'suspended' | 'canceled';
export type RegistrationApprovalStatus = 'pending_review' | 'approved' | 'rejected';

export interface Company {
  id: string;
  name: string;
  abn: string;
  suburb: string;
  logo: string | null;
  billing_status: BillingStatus;
  registration_approval_status: RegistrationApprovalStatus;
  plan_tier: string | null;
  business_type: string | null;
  created_at: string;
  subscription_current_period_end: string | null;
  stripe_customer_id: string | null;
}

export interface CompanyDetail extends Company {
  admin_users?: CompanyAdmin[];
  member_count?: number;
}

export interface CompanyAdmin {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
}

// ─── User / Platform ──────────────────────────────────────────────────────────
export type PlatformStaffRole = 'super_admin' | 'support';

export interface PlatformUser {
  id: string;
  email: string;
  role: PlatformStaffRole;
}

export interface PlatformMe {
  user: PlatformUser;
  platform: { role: PlatformStaffRole };
}

// ─── Worker ───────────────────────────────────────────────────────────────────
export interface Worker {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  created_at: string;
}

// ─── Document ─────────────────────────────────────────────────────────────────
export interface PlatformDocument {
  id: string;
  name: string;
  type: string | null;
  status: string | null;
  expiry_required: boolean | null;
  created_at: string;
  updated_at: string | null;
}

// ─── Role Template ────────────────────────────────────────────────────────────
export interface RoleTemplate {
  id: string;
  name: string;
  details: string | null;
  status: string | null;
  company_id: string | null;
  created_at: string;
}

// ─── Task Template ────────────────────────────────────────────────────────────
// ─── Task Template ────────────────────────────────────────────────────────────
export interface TaskCustomField {
  id: string;
  name: string;
  fieldType: 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'date' | 'image' | 'signature' | 'location';
  required: boolean;
  options?: string[];               // for select type
  phase?: 'creation' | 'completion';
}

export interface TaskCompletionRequirements {
  image?: boolean;
  signature?: boolean;
  number?: boolean;
  location?: boolean;
  description?: boolean;
  checklist?: boolean;
}

export interface TaskDefaultPayment {
  unit: 'no_pay' | 'per_unit' | 'per_hour' | 'fixed';
  amount: number;
}

export interface TaskTemplate {
  id: string;
  name: string;
  details?: string | null;           // maps from DB `description`
  status?: string | null;
  type?: string | null;              // 'general' | 'inspection' | 'maintenance' | 'installation'
  itemCount?: number;                // checklist item count
  taskCount?: number;                // total task instances from this template
  userCount?: number;                // unique workers with tasks
  assignedCount?: number;
  unassignedCount?: number;
  completion?: TaskCompletionRequirements;
  customFields?: TaskCustomField[];
  defaultPayment?: TaskDefaultPayment;
  isGlobal?: boolean;
  sourceGlobalTemplateId?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/** Returned by GET /api/resource-center/tasks/templates/:id */
export interface TaskTemplateDetail extends TaskTemplate {
  libraryItems?: Array<{ id: string | bigint | null; type: string }>;
}

// ─── Inventory Template ───────────────────────────────────────────────────────
export interface InventoryTemplate {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

// ─── Content Library ──────────────────────────────────────────────────────────
export interface ContentLibraryItem {
  id: string;
  name: string;
  details: string | null;
  kind: 'information' | 'training';
  status: string | null;
  created_at: string;
}

// ─── Operations Post ─────────────────────────────────────────────────────────
export interface OperationsPost {
  id: string;
  title: string;
  body: string;
  category: string;
  company_id: string | null;
  author_id: string;
  created_at: string;
}

// ─── Audit ────────────────────────────────────────────────────────────────────
export interface AuditLog {
  id: string;
  action: string;
  actor_email: string;
  target: string | null;
  created_at: string;
}

// ─── Registration Lead ────────────────────────────────────────────────────────
export interface RegistrationLead {
  id: string;
  company_name: string;
  email: string;
  created_at: string;
}

// ─── Paginated Response ───────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
}

// ─── API Result ───────────────────────────────────────────────────────────────
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };
