import { useQuery } from '@tanstack/react-query';

import { getEmployeeWorkContext } from '@/src/api/endpoints/auth';

export const workContextKey = ['work-context'] as const;

/**
 * The worker's cross-company context. Not company-scoped, so its key has no
 * companyId. Used by the auth gate, company switcher and invitations badge.
 */
export function useWorkContextQuery() {
  return useQuery({
    queryKey: workContextKey,
    queryFn: getEmployeeWorkContext,
  });
}
