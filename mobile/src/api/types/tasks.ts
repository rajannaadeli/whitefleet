/**
 * GET /api/resource-center/tasks/instances/mine?companyId=
 * Workers can view their assigned tasks and update status to in_progress / completed.
 */
export interface TaskAssignee {
  id: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  status: string;
}

export interface TaskAssignmentLog {
  id: string;
  userId: string;
  userName: string;
  startedAt: string | null;
  endedAt: string | null;
  notes: string | null;
}

export interface TaskInstance {
  id: string;
  templateId: string;
  templateName: string;
  name: string;
  details: string;
  status: string;
  priority: string;
  dueDate: string | null;
  scheduledAt: string | null;
  createdAt: string;
  assignees: TaskAssignee[];
  assigneeNames: string[];
  assignmentLogs: TaskAssignmentLog[];
  completionRequirements: Record<string, boolean>;
  templateCustomFields: TaskCustomField[];
  completionData: TaskCompletionData | null;
  data: Record<string, unknown>;
  scheduling: Record<string, unknown>;
  payment: TaskPayment | null;
}

export interface TaskPayment {
  unit: 'no_pay' | 'per_unit' | 'per_hour' | 'fixed' | string;
  amount: number;
}

export interface TaskCompletionData {
  proofType?: string;
  imageUrl?: string | null;
  signatureUrl?: string | null;
  numberValue?: number | null;
  location?: { lat: number; lng: number; accuracy?: number } | null;
  description?: string | null;
  checklist?: Record<string, boolean> | null;
  completionFields?: Record<string, string>;
  adminNote?: string | null;
  completedAt?: string;
}

export interface TaskCustomField {
  id: string;
  name: string;
  fieldType: string;
  phase?: 'creation' | 'completion';
  required?: boolean;
  options?: string[];
}

/** PATCH /api/resource-center/tasks/instances/:id — worker-scoped payload */
export interface WorkerTaskPatch {
  status: 'in_progress' | 'completed';
  completionData?: TaskCompletionData;
}

/** POST /api/resource-center/tasks/upload-completion-file */
export interface UploadProofResult {
  url: string;
  storagePath: string | null;
  warning?: string;
}
