import { apiRequest } from '@/src/api/client';
import type { EmployeeWorkContext } from '@/src/api/types/work-context';

/**
 * The worker's cross-company context: every active membership + pending
 * invitations. Drives the auth gate, the company switcher, and invitations.
 * Not company-scoped (returns all companies), so we opt out of ?companyId.
 */
export function getEmployeeWorkContext() {
  return apiRequest<EmployeeWorkContext>('/api/auth/employee-work-context', { scoped: false });
}
