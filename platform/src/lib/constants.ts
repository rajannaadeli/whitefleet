// ─── Route constants ──────────────────────────────────────────────────────────
export const ROUTES = {
  signIn: '/sign-in',
  dashboard: '/dashboard',
  dashboardSales: '/dashboard/sales',
  dashboardAnalytics: '/dashboard/analytics',

  companies: '/companies',
  companiesApprovals: '/companies/approvals',
  companiesRegistrationLeads: '/companies/registration-leads',
  companyDetail: (id: string) => `/companies/${id}`,

  workers: '/workers',
  walletVerifications: '/wallet-verifications',
  announcements: '/announcements',
  communicationsMessages: '/communications/messages',

  documents: '/documents',
  documentDetail: (id: string) => `/documents/${id}`,

  roleTemplates: '/role-templates',
  globalTaskTemplates: '/global-task-templates',
  globalInventoryTemplates: '/global-inventory-templates',
  information: '/information',
  training: '/training',

  billingSubscriptions: '/billing/subscriptions',
  billingPackages: '/billing/packages',
  billingDomains: '/billing/domains',
  billingPurchaseTransactions: '/billing/purchase-transactions',

  audit: '/audit',
  activities: '/activities',
  profile: '/profile',
  settings: '/settings',
  settingsGeneral: '/settings/general',
  settingsSecurity: '/settings/security',
  settingsNotifications: '/settings/notifications',
  settingsAppearance: '/settings/appearance',
  settingsConnectedApps: '/settings/connected-apps',
} as const;

// ─── Display labels ───────────────────────────────────────────────────────────
export const BILLING_LABELS: Record<string, string> = {
  unpaid: 'Unpaid',
  active: 'Active',
  suspended: 'Suspended',
  canceled: 'Canceled',
};

export const REGISTRATION_LABELS: Record<string, string> = {
  pending_review: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const PLATFORM_ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  support: 'Support',
};

// ─── Sidebar nav definition ───────────────────────────────────────────────────
export type NavItem = {
  label: string;
  href: string;
  icon?: string;
  requireRole?: string;
};

export type NavCategory = {
  id: string;
  label: string;
  icon: string;
  items: NavItem[];
};

export const NAV_CATEGORIES: NavCategory[] = [
  {
    id: 'main',
    label: 'Main',
    icon: 'layout-grid',
    items: [
      { label: 'Dashboard', href: ROUTES.dashboard, icon: 'layout-grid' },
    ],
  },
  {
    id: 'companies',
    label: 'Companies',
    icon: 'building',
    items: [
      { label: 'Companies', href: ROUTES.companies, icon: 'building' },
      { label: 'Approvals', href: ROUTES.companiesApprovals, icon: 'check-circle' },
      { label: 'Registration Leads', href: ROUTES.companiesRegistrationLeads, icon: 'user-plus' },
    ],
  },
  {
    id: 'workers',
    label: 'Workers',
    icon: 'users',
    items: [
      { label: 'Worker Pool', href: ROUTES.workers, icon: 'users' },
    ],
  },
  {
    id: 'library',
    label: 'Library',
    icon: 'file-text',
    items: [
      { label: 'Documents', href: ROUTES.documents, icon: 'file-text' },
      { label: 'Role Templates', href: ROUTES.roleTemplates, icon: 'shield' },
      { label: 'Task Templates', href: ROUTES.globalTaskTemplates, icon: 'check-square' },
      { label: 'Inventory Templates', href: ROUTES.globalInventoryTemplates, icon: 'package' },
      { label: 'Information', href: ROUTES.information, icon: 'info' },
      { label: 'Training', href: ROUTES.training, icon: 'graduation-cap' },
    ],
  },
  {
    id: 'communications',
    label: 'Communications',
    icon: 'megaphone',
    items: [
      { label: 'Platform Posts', href: ROUTES.announcements, icon: 'megaphone' },
      { label: 'Chats', href: ROUTES.communicationsMessages, icon: 'message-circle' },
      { label: 'Activities', href: ROUTES.activities, icon: 'activity' },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    icon: 'credit-card',
    items: [
      { label: 'Subscriptions', href: ROUTES.billingSubscriptions, icon: 'credit-card' },
      { label: 'Packages', href: ROUTES.billingPackages, icon: 'box' },
      { label: 'Domains', href: ROUTES.billingDomains, icon: 'globe' },
      { label: 'Transactions', href: ROUTES.billingPurchaseTransactions, icon: 'receipt' },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    icon: 'user',
    items: [
      { label: 'Audit Log', href: ROUTES.audit, icon: 'list', requireRole: 'super_admin' },
      { label: 'Profile', href: ROUTES.profile, icon: 'user' },
      { label: 'Settings', href: ROUTES.settingsGeneral, icon: 'settings' },
    ],
  },
];
