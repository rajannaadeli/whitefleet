// ─── Core API Patterns ────────────────────────────────────────────────────────

/**
 * Most server endpoints return { success: true, data: T }.
 * api-client.ts unwraps this automatically, so hooks receive T directly.
 * Use these shapes to type what the hook returns, not the raw HTTP body.
 */
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
}

/** For endpoints that return { data: T[], meta: { total: number } } */
export interface ListWithMeta<T> {
  data: T[];
  meta: { total: number };
}

// ─── Finance ──────────────────────────────────────────────────────────────────
export interface Expense {
  id: string;
  companyId: string;
  userId: string | null;
  userName: string;
  category: string;
  description: string | null;
  amount: number;
  date: string;
  status: 'pending' | 'approved' | 'rejected';
  receiptUrl: string | null;
  approvedBy: string | null;
  approvedByName: string | null;
  createdAt: string;
}

export interface Income {
  id: string;
  companyId: string;
  source: string;
  description: string | null;
  amount: number;
  date: string;
  category: string | null;
  createdAt: string;
}

export interface Invoice {
  id: string;
  companyId: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail: string | null;
  items: any[];
  subtotal: number | null;
  taxRate: number | null;
  total: number | null;
  status: 'draft' | 'sent' | 'paid' | 'overdue';
  dueDate: string | null;
  sentAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

// ─── Financial Details (GET /api/auth/employee-financial-details) ─────────────
export interface EmployeeFinancialDetails {
  bank: {
    accountName: string;
    bsb: string;
    accountNumber: string;
    bankName: string;
  };
  tax: {
    tfn: string;
    verified: boolean;
    verifiedDate: string | null;
  };
  superDetails: {
    fundName: string;
    memberNumber: string;
    usi: string;
    verified: boolean;
  };
}

// ─── Auth / Company Gate ──────────────────────────────────────────────────────

export interface CompanyGateResponse {
  /** Present when user has no company linked yet. All other fields may be absent. */
  needsRegistration?: boolean;
  needsBootstrap?: boolean;
  needsApproval?: boolean;
  invalidRole?: boolean;
  reason?: string;

  id?: number;
  email?: string | null;
  name?: string;
  profile_photo?: string | null;
  company_id?: string | null;
  company_name?: string | null;
  company_logo?: string | null;
  systemrole?: string;
  isEmployee?: boolean;
  isPlatformStaff?: boolean;
  accessPhase?: string;
  membershipCount?: number;
  employeeNoCompanies?: boolean;
  allCompanies?: {
    id: string;
    name: string;
    logo: string | null;
    role: string;
    isMainAdmin: boolean;
  }[];
}

// ─── Employees — List Shape (GET /api/auth/team-users) ───────────────────────

/**
 * Minimal shape returned in the team-users LIST.
 * Server returns { success: true, data: EmployeeListItem[], meta: { total: number } }
 * but api-client unwraps to the inner data array.
 */
export interface EmployeeListItem {
  id: string;                       // Already stringified by server (bigint → string)
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  status?: string | null;
  user_details: {
    systemrole: string | null;
    phone: string | null;
    profile_photo: string | null;
  } | null;
}

// ─── Employee — Detail Shape (GET /api/auth/team-users/:id) ──────────────────

/**
 * Full shape returned from the team-users DETAIL endpoint.
 * Includes personal, contact, and emergency contact fields.
 */
export interface EmployeeDetail {
  id: string;
  email: string | null;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  user_details: {
    systemrole: string | null;
    phone: string | null;
    address: string | null;
    dob: string | null;             // ISO date string "YYYY-MM-DD"
    gender: string | null;
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    profile_photo?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
    job_type?: string | null;
    medical_condition?: string | null;
    incident_history?: string | null;
    code?: string | null;
    status?: string | null;
  } | null;
}

/** @deprecated Use EmployeeListItem or EmployeeDetail instead */
export type Employee = EmployeeListItem;

// ─── HRM ─────────────────────────────────────────────────────────────────────

export interface Department {
  id: string;
  name: string;
  description?: string | null;
  head_id?: string | null;
  created_at?: string | null;
}

export interface Designation {
  id: string;
  name: string;
  department_id?: string | null;
  created_at?: string | null;
}

export interface Leave {
  id: string;
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at?: string | null;
}

export interface LeaveType {
  id: string;
  name: string;
  days_allowed?: number | null;
  is_paid?: boolean;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;                     // ISO date string "YYYY-MM-DD"
  description?: string | null;
  company_id?: string;
}

export interface Shift {
  id: string;
  name: string;
  start_time?: string | null;
  end_time?: string | null;
}

// ─── Attendance ───────────────────────────────────────────────────────────────

export interface AttendanceRecord {
  id: string;
  user_id?: string;
  company_id?: string;
  check_in_time?: string | null;
  check_out_time?: string | null;
  check_in_lat?: number | null;
  check_in_lng?: number | null;
  check_out_lat?: number | null;
  check_out_lng?: number | null;
  check_in_status?: string | null;
  roster_id?: string | null;
  created_at?: string | null;
}

// ─── Resource Center — Base Type ──────────────────────────────────────────────

/**
 * Most resource-center /:kind endpoints return { items: T[], total: number }.
 * Resources share this base shape; extend per-kind for specific fields.
 */
export interface ResourceItem {
  id: string;
  name?: string | null;
  description?: string | null;
  status?: string | null;           // 'start' | 'pause' | 'stop'
  created_at?: string | null;
  updated_at?: string | null;
  company_id?: string | null;       // null = global template
  [key: string]: unknown;
}

// ─── Roles & Groups ───────────────────────────────────────────────────────────

/** Shape from GET /api/resource-center/roles */
export interface CompanyRole {
  id: string;
  name: string;
  status: string | null;           // 'start' | 'pause' | 'stop'
  details: string;
  isSystem?: boolean;
  /** Which system surface this designation grants: 'worker' | 'staff' | 'admin'. */
  systemRole: string;
  mobileAccess: boolean;
  requiresCompliance: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  assignments: number;             // workers assigned
  permissionCount: number;
  roleDocumentIds: string[];
  roleTrainingIds: string[];
  roleOtherTags: string[];
}

/** Shape from GET /api/resource-center/roles/templates */
export interface GlobalRoleTemplate {
  id: string;
  name: string;
  details: string;
  status: string | null;
  roleDocumentIds: string[];
  roleTrainingIds: string[];
  roleOtherTags: string[];
  source: 'whitefleet';
}

/** Shape from GET /api/resource-center/roles/requirements/options */
export interface RoleRequirementOption {
  id: string;
  name: string;
  kind: 'document' | 'training';
  source: 'company' | 'whitefleet';
}

/** @deprecated Use CompanyRole instead */
export interface Role {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  company_id?: string | null;
  created_at?: string | null;
  requirements?: RoleRequirement[];
}

/** @deprecated Use RoleRequirementOption instead */
export interface RoleRequirement {
  id: string;
  role_id: string;
  requirement_type: 'document' | 'training';
  requirement_id: string;
  name?: string;
  is_mandatory?: boolean;
}

/** Member within a group */
export interface GroupMember {
  id: string;
  name: string;
  role: string;                    // 'admin' | 'supervisor' | 'accountant' | 'user'
  profilePhoto: string | null;
}

/** Shape from GET /api/resource-center/groups */
export interface CompanyGroup {
  id: string;
  name: string;
  status: string | null;           // 'start' | 'pause' | 'stop'
  details: string;                 // notes
  groupTags: string[];
  assignmentOption: string;        // 'manual' | 'pool'
  owner: GroupMember | null;
  leaders: GroupMember[];
  members: GroupMember[];
  membersPreview: GroupMember[];
  membersExtraCount: number;
  createdAt: string | null;
  updatedAt: string | null;
  assignments: number;
}

/** @deprecated Use CompanyGroup instead */
export interface Group {
  id: string;
  name: string;
  description?: string | null;
  tags?: string | null;
  notes?: string | null;
  status?: string | null;
  group_type?: string | null;
  assignment?: string | null;
  created_at?: string | null;
  members_count?: number;
}

// ─── Compliance & Documents ────────────────────────────────────────────────────

export interface CompanyDocument {
  id: string;
  name?: string | null;
  documentType?: string | null;
  templateType?: string | null;
  details?: string | null;
  status?: string | null;            // 'start' | 'pause' | 'stop'
  expiryRequired?: boolean | null;
  required?: boolean | null;
  frontside?: boolean | null;
  backside?: boolean | null;
  file?: boolean | null;
  collectionMode?: string | null;
  jurisdiction?: string | null;
  isGlobal?: boolean;
  created_at?: string | null;
}

/** @deprecated Use CompanyDocument instead */
export interface DocumentLibraryItem {
  id: string;
  name: string;
  type?: string | null;
  expiry_required?: boolean;
  status?: string | null;           // 'start' | 'pause' | 'stop'
  collection_mode?: string | null;
  is_required?: boolean;
  front_and_back?: boolean;
  file_upload?: boolean;
  created_at?: string | null;
}

/** Content library item returned by /api/content-libraries/:kind */
export interface LibraryItem {
  id: string;
  name: string;
  details?: string | null;
  status?: string | null;            // 'start' | 'pause' | 'stop'
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface TrainingItem {
  id: string;
  name: string;
  description?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface InformationItem {
  id: string;
  name: string;
  content?: string | null;
  status?: string | null;
  created_at?: string | null;
}

export interface ComplianceFlow {
  id: string;
  name?: string | null;
  workflowKey?: string | null;
  details?: string | null;
  execution?: string | null;         // 'sequential' | 'parallel'
  durationDays?: number | null;
  lifecycleStatus?: string | null;   // 'draft' | 'production' | 'paused'
  steps?: unknown[];
  updatedAt?: string | null;
}

export interface EmployeeDocumentRequirement {
  documentId: string;
  name: string;
  details?: string | null;
  requiredByRole: string;
  expiryRequired?: boolean;
  required?: boolean;
  frontside?: boolean;
  backside?: boolean;
  status?: string | null;
  submission: {
    id: string;
    status: string;                  // 'pending' | 'approved' | 'rejected'
    uploadedAt?: string | null;
    expiryDate?: string | null;
    frontImage?: string | null;
    backImage?: string | null;
    filePath?: string | null;
  } | null;
  // Present when the worker satisfied this requirement by sharing a verified-once
  // wallet document instead of re-uploading (the Wallet↔compliance bridge).
  satisfiedFromWallet?: {
    walletDocumentId: string;
    name: string | null;
    category: string | null;
    values: Record<string, string>;
    fileUrl: string | null;
    verificationStatus: string;      // 'pending' | 'verified' | 'rejected'
    grantedAt: string | null;
  } | null;
}



// ─── Roster ───────────────────────────────────────────────────────────────────

export interface RosterTemplate {
  id: string;
  name: string;
  code?: string | null;
  details?: string | null;           // maps from DB `description`
  status?: string | null;            // 'active' | 'inactive'  (derived from is_active)
  location?: string | null;
  locationType?: string | null;      // 'none' | 'text' | 'geo'
  locationGeo?: Record<string, unknown> | null;
  cycleStartDate?: string | null;    // ISO date — stored in location_json; used as schedule origin
  shiftTimes: {
    dayStart?: string | null;        // "06:00"
    dayEnd?: string | null;
    nightStart?: string | null;
    nightEnd?: string | null;
    earlyOffset?: number;            // minutes, default 60
  };
  blocks: RosterBlock[];
  blocksCount: number;
  assignments: number;               // number of workers assigned
  assignedToMe?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface RosterBlock {
  id: string;
  name: string;                      // maps from DB `block_name`
  days: number;                      // pattern.length
  pattern: string[];                 // e.g. ["D","D","N","N","O","O","O"]
}

export interface GlobalRosterTemplate extends RosterTemplate {
  source: 'whitefleet';
}

// ─── Tasks ────────────────────────────────────────────────────────────────────

export interface TaskCustomField {
  id: string;
  name: string;
  fieldType: 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'date' | 'image' | 'signature' | 'location';
  required: boolean;
  options?: string[];               // for select type
  /**
   * Phase determines WHEN this field is shown:
   * - "creation" → shown during task creation (Step 2 of CreateTaskSheet)
   * - "completion" → shown when marking a task complete (admin completion gate + mobile)
   * Defaults to "creation" if absent (backward compat).
   */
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
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Returned by GET /api/resource-center/tasks/templates/:id */
export interface TaskTemplateDetail extends TaskTemplate {
  libraryItems?: Array<{ id: string | bigint | null; type: string }>;
  tasks?: TaskInstance[];
}

export interface TaskCompletionData {
  /** Proof of completion — all enabled proof types stored here */
  proofType?: 'image' | 'signature' | 'number' | 'location' | 'description' | 'checklist';
  
  // ── Per-proof-type values ──────────────────────────────────────────────────
  /** Photo proof — public URL from Supabase Storage */
  imageUrl?: string | null;
  /** Signature proof — SVG data URI or Supabase Storage URL */
  signatureUrl?: string | null;
  /** Number entry proof — the numeric value submitted */
  numberValue?: number | null;
  /** GPS location proof — lat/lng pair */
  location?: { lat: number; lng: number; accuracy?: number; address?: string } | null;
  /** Description/text proof */
  description?: string | null;
  /** Checklist proof — keyed by checklist item label, value = checked state */
  checklist?: Record<string, boolean> | null;
  
  // ── All enabled proofs as a flat record (for backward compat) ─────────────
  /** Map of proofType → value for multi-proof templates */
  proofs?: Record<string, unknown>;

  /** Task Completion custom field values (Section B) */
  completionFields?: Record<string, unknown>;
  completedAt?: string | null;
  completedByAdminId?: string | null;
  
  /** Admin override note */
  adminNote?: string | null;
}

export interface TaskInstance {
  id: string;
  templateId: string;
  templateName: string;
  name: string;                      // task title (maps from DB `title`)
  details?: string | null;
  status: string;                    // 'pending' | 'assigned' | 'in_progress' | 'completed' | 'verified' | 'rejected' | 'cancelled'
  priority?: string | null;          // 'low' | 'medium' | 'high' | 'urgent'
  dueDate?: string | null;
  scheduledAt?: string | null;
  createdAt?: string | null;
  assignees: Array<{
    id: string;
    name: string;
    email: string;
    profilePhoto: string | null;
    status: string;
  }>;
  assigneeNames: string[];
  data?: Record<string, unknown>;    // creation-phase custom field values
  scheduling?: Record<string, unknown>;
  payment?: Record<string, unknown>;
  /**
   * Completion-phase data — proof of completion + Section B field values.
   * Populated when admin marks complete or worker submits from mobile.
   */
  completionData?: TaskCompletionData | null;
  /** Template's completion requirements (mirrors template.completion) */
  completionRequirements?: Record<string, boolean>;
  /** Template's custom fields (for rendering completion form) */
  templateCustomFields?: TaskCustomField[];
}



// ─── Inventory ────────────────────────────────────────────────────────────────

export interface InventoryTemplate {
  id: string;
  name: string;
  details?: string | null;                // maps from DB `description`
  status?: string | null;
  rentable?: boolean;                     // server returns `rentable` (not is_rentable)
  category?: string | null;               // asset taxonomy: vehicle|tool|device|ppe|access|other
  fieldCount?: number;
  itemCount?: number;
  assignedCount?: number;
  isGlobal?: boolean;
  sourceGlobalTemplateId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface InventoryTemplateDetail extends InventoryTemplate {
  isRentable: boolean;
  fields: Array<Record<string, unknown>>;
  defaultPayment: Record<string, unknown>;
  items: InventoryItem[];
}

export interface InventoryItem {
  id: string;
  templateId: string;
  templateName: string;
  itemName: string;
  status: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  assignees: Array<{
    id: string;
    name: string;
    email: string;
    profilePhoto: string | null;
  }>;
  assigneeNames: string[];
  currentRental: {
    rentalStartAt: string | null;
    rentalEndAt: string | null;
  } | null;
  pendingRentCharge: Record<string, unknown> | null;
  formData: Record<string, unknown>;
  payment: Record<string, unknown>;
  deduction: {
    id: string;
    amount: string;
    unit: string;
    status: string;
  } | null;
  assignmentLogs?: Array<{
    id: string;
    userId: string;
    userName: string;
    startedAt: string | null;
    endedAt: string | null;
    rentalStartAt: string | null;
    rentalEndAt: string | null;
    notes: string | null;
  }>;
}


// ─── Finance ─────────────────────────────────────────────────────────────────


// ─── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardStats {
  totalEmployees: number;
  pendingLeaves: number;
  openTasks: number;
  monthlyExpenses: number;
  attendanceToday: number;
  newEmployeesThisMonth: number;
}
