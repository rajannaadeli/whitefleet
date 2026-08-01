// ─── Route constants ────────────────────────────────────────────────────────
export const ROUTES = {
  // Auth
  signIn: '/sign-in',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',

  // App
  dashboard: '/dashboard',

  // People — My Team (manager view) + full directory
  team: '/team',
  teamMember: (id: string | number = ':id') => `/team/${id}`,
  employees: '/employees',
  allEmployees: '/employees/all',
  employeeAdd: '/employees/add',
  employeeEdit: (id: string | number = ':id') => `/employees/${id}/edit`,
  employeeDetail: (id: string | number = ':id') => `/employees/${id}`,

  // People — Departments & Designations
  departments: '/hrm/departments',
  designations: '/hrm/designations',
  // attendance: '/hrm/attendance',
  leaves: '/hrm/leaves',
  leavesAdmin: '/hrm/leaves/admin',
  leaveTypes: '/hrm/leave-types',
  holidays: '/hrm/holidays',
  shifts: '/hrm/shifts',
  payroll: '/hrm/payroll',

  // Operations
  operations: '/operations',
  attendance: '/operations/attendance', 
  todayTasks: '/operations/today-tasks',
  jobApprovals: '/operations/job-approvals',

  // Resource Center
  taskTemplates: '/resource-center/task-templates',

  // Compliance
  complianceLibrary: '/compliance',
  documentsLibrary: '/compliance/documents',
  informationLibrary: '/compliance/information',
  trainingLibrary: '/compliance/training',
  complianceAutomation: '/compliance/automation',

  // Roster (Phase 5)
  roster: '/roster',
  rosterTemplates: '/roster/templates',

  // Assets (Asset Management)
  assets: '/assets',
  assetType: (id: string | number = ':id') => `/assets/${id}`,
  liveMap: '/live-map',

  // Inventory (Phase 7)
  inventoryTemplates: '/inventory/templates',
  inventoryItems: '/inventory/items',
  products: '/inventory/products',
  productDetail: (id: string | number = ':id') => `/inventory/products/${id}`,
  productAdd: '/inventory/products/add',
  lowStock: '/inventory/low-stock',

  // Finance
  expenses: '/finance/expenses',
  income: '/finance/income',
  accounts: '/finance/accounts',
  balanceSheet: '/finance/balance-sheet',
  cashFlow: '/finance/cash-flow',

  // Sales
  sales: '/sales',
  invoices: '/sales/invoices',
  reports: '/reports',

  // Communications
  socialFeed: '/communications/feed',
  teamChat: '/communications/chat',
  calendar: '/communications/calendar',
  notes: '/communications/notes',

  // Settings & Profile
  settings: '/settings',
  settingsGeneral: '/settings/general',
  settingsFinancial: '/settings/financial',
  settingsSystem: '/settings/system',
  profile: '/profile',
} as const;

// ─── Navigation groups ───────────────────────────────────────────────────────

export type NavItem = {
  label: string;
  href: string;
  icon: string;
  children?: NavItem[];
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', href: ROUTES.dashboard, icon: 'layout-grid' },
    ],
  },
  {
    label: 'People',
    items: [
      { label: 'My Employees', href: ROUTES.employees, icon: 'users' },
      { label: 'All Employees', href: ROUTES.allEmployees, icon: 'users-round' },
      { label: 'Departments', href: ROUTES.departments, icon: 'building-2' },
      { label: 'Designations', href: ROUTES.designations, icon: 'briefcase' },
    ],
  },
  {
    label: 'HRM',
    items: [
      { label: 'Leaves', href: ROUTES.leaves, icon: 'calendar-off' },
      { label: 'Holidays', href: ROUTES.holidays, icon: 'calendar-days' },
      { label: 'Shifts', href: ROUTES.shifts, icon: 'rotate-cw' },
      { label: 'Payroll', href: ROUTES.payroll, icon: 'banknote' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Attendance', href: ROUTES.attendance, icon: 'timer' },
      { label: "Today's Tasks", href: ROUTES.todayTasks, icon: 'check-square' },
      { label: 'Job Approvals', href: ROUTES.jobApprovals, icon: 'check-circle-2' },
    ],
  },
  {
    label: 'Roster',
    items: [
      { label: 'Schedule', href: ROUTES.roster, icon: 'grid-3x3' },
      { label: 'Templates', href: ROUTES.rosterTemplates, icon: 'layout-template' },
    ],
  },
  {
    label: 'Compliance',
    items: [
      { label: 'Documents', href: ROUTES.documentsLibrary, icon: 'file-text' },
      { label: 'Information', href: ROUTES.informationLibrary, icon: 'info' },
      { label: 'Training', href: ROUTES.trainingLibrary, icon: 'graduation-cap' },
      { label: 'Automation', href: ROUTES.complianceAutomation, icon: 'zap' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Templates', href: ROUTES.inventoryTemplates, icon: 'package' },
      { label: 'Items', href: ROUTES.inventoryItems, icon: 'box' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Expenses', href: ROUTES.expenses, icon: 'trending-down' },
      { label: 'Income', href: ROUTES.income, icon: 'trending-up' },
      { label: 'Invoices', href: ROUTES.invoices, icon: 'receipt' },
      { label: 'Accounts', href: ROUTES.accounts, icon: 'landmark' },
      { label: 'Balance Sheet', href: ROUTES.balanceSheet, icon: 'scale' },
      { label: 'Cash Flow', href: ROUTES.cashFlow, icon: 'arrow-right-left' },
    ],
  },
  {
    label: 'Communications',
    items: [
      { label: 'Social Feed', href: ROUTES.socialFeed, icon: 'rss' },
      { label: 'Team Chat', href: ROUTES.teamChat, icon: 'message-circle' },
      { label: 'Calendar', href: ROUTES.calendar, icon: 'calendar' },
      { label: 'Notes', href: ROUTES.notes, icon: 'sticky-note' },
    ],
  },
  {
    label: 'Reports',
    items: [
      { label: 'Reports', href: ROUTES.reports, icon: 'bar-chart-3' },
    ],
  },
  {
    label: 'Account',
    items: [
      { label: 'Settings', href: ROUTES.settingsGeneral, icon: 'settings' },
      { label: 'Profile', href: ROUTES.profile, icon: 'user' },
    ],
  },
];

// ─── Company roles ───────────────────────────────────────────────────────────
export const COMPANY_ROLE_LABELS: Record<string, string> = {
  admin: 'Admin',
  supervisor: 'Supervisor',
  accountant: 'Accountant',
  employee: 'Employee',
};

// ─── Access phases ───────────────────────────────────────────────────────────
export const ACCESS_PHASE_MESSAGES: Record<string, string> = {
  pending_registration: 'Your company registration is pending review.',
  rejected: 'Your company registration was rejected. Contact support.',
  canceled: 'Your subscription has been cancelled.',
  suspended: 'Your account has been suspended.',
  expired: 'Your subscription has expired. Please renew to continue.',
  no_employee_membership: 'You are not associated with any company yet.',
  no_company: 'No company found for your account.',
};

// ─── Resource status labels ───────────────────────────────────────────────────
/** Maps server resource status ('start' | 'pause' | 'stop') to display labels */
export const RESOURCE_STATUS_LABELS: Record<string, string> = {
  start: 'Active',
  pause: 'Paused',
  stop: 'Stopped',
};
