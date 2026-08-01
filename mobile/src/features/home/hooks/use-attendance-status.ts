import { useQuery } from '@tanstack/react-query';

import { getAttendanceStatus } from '@/src/api/endpoints/attendance';
import { useActiveCompany } from '@/src/providers/active-company';

/**
 * ★ GOLDEN DATA-HOOK TEMPLATE ★
 * Every company-scoped feature hook should copy this shape:
 *  - the query key INCLUDES the active company id, so switching companies
 *    refetches automatically and never shows stale cross-tenant data;
 *  - `enabled` waits until a company is selected;
 *  - it returns typed, already-unwrapped data straight from the endpoint fn.
 */
export function useAttendanceStatusQuery() {
  const { activeCompanyId } = useActiveCompany();
  return useQuery({
    queryKey: ['attendance-status', activeCompanyId],
    queryFn: getAttendanceStatus,
    enabled: !!activeCompanyId,
  });
}
