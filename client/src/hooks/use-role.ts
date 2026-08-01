import { useCompany } from '@/hooks/use-company';

export function useRole() {
  const { role } = useCompany();
  
  return {
    isAdmin: role === 'admin',
    isSupervisor: role === 'supervisor',
    isAccountant: role === 'accountant',
    isEmployee: role === 'employee',
    // Finance
    canAccessFinance: role === 'admin' || role === 'accountant',
    canViewPayroll: role === 'admin' || role === 'accountant',
    // Settings & billing
    canAccessSettings: role === 'admin',
    canManageBilling: role === 'admin',
    // HR & people
    canManageRoles: role === 'admin',
    /** Admin can edit employee profiles; supervisors are read-only */
    canEditEmployeeDetails: role === 'admin',
    /** Admin or supervisor can invite workers (supervisors scoped to their dept) */
    canInviteWorkers: role === 'admin' || role === 'supervisor',
    /** Only admin can assign department memberships */
    canAssignDepartments: role === 'admin',
    /** Admin sees all departments; supervisor sees only their own */
    canSeeAllDepartments: role === 'admin',
    // Operations
    canManageRosters: role === 'admin' || role === 'supervisor',
    canManageHolidays: role === 'admin' || role === 'supervisor',
    // Compliance
    canAccessCompliance: role !== 'accountant',
    canManageComplianceAutomation: role === 'admin',
    canAccessSales: role === 'admin',
  };
}
