import { useState, useMemo } from 'react';
import { useCompany } from '@/hooks/use-company';
import { useRole } from '@/hooks/use-role';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import type { CompanyGroup } from '@/types';

export interface DepartmentScope {
  /** All departments visible to this actor */
  departments: CompanyGroup[];
  /** Currently selected department ID (null = all) */
  selectedDeptId: string | null;
  setSelectedDeptId: (id: string | null) => void;
  /** Whether to show the department filter UI at all */
  showDeptFilter: boolean;
  /** The URL fragment to append to API calls: '' or '&departmentId=xxx' */
  deptQueryParam: string;
  loading: boolean;
}

/**
 * useDepartmentScope — centralises department filtering logic.
 *
 * - Admin: sees all departments; can pick one or leave as "all".
 * - Supervisor: by default sees all departments they lead, can optionally
 *   pick one to narrow further. (Full-dept visibility per spec.)
 * - Accountant / Employee: no department filter shown.
 */
export function useDepartmentScope(): DepartmentScope {
  const { api } = useAuth();
  const { companyId, userId } = useCompany();
  const { isAdmin, isSupervisor } = useRole();

  const { data: allDepts, loading } = useApiQuery<CompanyGroup[]>(
    api,
    `/api/resource-center/groups?companyId=${companyId}`,
  );

  /**
   * For supervisors: filter to only the departments they lead (server already
   * knows this but client uses the leaders[] array from the response so we
   * can show a sensible subset without a separate API call).
   */
  const visibleDepts = useMemo<CompanyGroup[]>(() => {
    if (!allDepts) return [];
    if (isAdmin) return allDepts;
    if (isSupervisor) {
      // Show departments where this user is listed as a leader
      return allDepts.filter((d) =>
        d.leaders.some((l) => l.id === String(userId)),
      );
    }
    return [];
  }, [allDepts, isAdmin, isSupervisor, userId]);

  const showDeptFilter = (isAdmin || isSupervisor) && visibleDepts.length > 0;

  // Default: null (all). Admins can freely clear back to null.
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);

  const deptQueryParam = selectedDeptId ? `&departmentId=${selectedDeptId}` : '';

  return {
    departments: visibleDepts,
    selectedDeptId,
    setSelectedDeptId,
    showDeptFilter,
    deptQueryParam,
    loading,
  };
}
