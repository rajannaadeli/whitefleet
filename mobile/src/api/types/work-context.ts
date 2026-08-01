/**
 * GET /api/auth/employee-work-context  (NOT company-scoped)
 * Source of truth: server/src/modules/auth/auth.service.ts → getEmployeeWorkContext
 * Captured payload: api-samples/employee-work-context.json
 *
 * When the worker has authed with Supabase but has no local profile yet,
 * the server returns { needsProfile: true, memberships: [], pendingInvitations: [] }
 * and omits userId/email — hence those are optional.
 */
export interface WorkContextMembership {
  companyId: string;
  companyName: string;
  logo: string | null;
  membershipId: number;
}

export interface WorkContextInvitation {
  invitationId: number;
  companyId: string;
  companyName: string;
  logo: string | null;
  inviteeFirstName: string | null;
  inviteeLastName: string | null;
  expiresAt: string | null;
}

export interface EmployeeWorkContext {
  needsProfile: boolean;
  userId?: number;
  email?: string | null;
  memberships: WorkContextMembership[];
  pendingInvitations: WorkContextInvitation[];
}
