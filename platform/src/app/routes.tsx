import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider } from '@/hooks/use-auth';
import { AuthBoundary } from './auth-boundary';
import { PlatformGate } from './platform-gate';
import { RootLayout } from './layout/root-layout';
import { ROUTES } from '@/lib/constants';

// ─── Lazy page imports ────────────────────────────────────────────────────────
const SignInPage = lazy(() => import('@/features/auth/sign-in-page').then((m) => ({ default: m.SignInPage })));
const AdminDashboard = lazy(() => import('@/features/dashboard/admin-dashboard').then((m) => ({ default: m.AdminDashboard })));
const CompaniesList = lazy(() => import('@/features/companies/companies-page').then((m) => ({ default: m.CompaniesList })));
const CompanyApprovals = lazy(() => import('@/features/companies/approvals-page').then((m) => ({ default: m.CompanyApprovals })));
const RegistrationLeads = lazy(() => import('@/features/companies/registration-leads-page').then((m) => ({ default: m.RegistrationLeads })));
const CompanyDetail = lazy(() => import('@/features/companies/company-detail-page').then((m) => ({ default: m.CompanyDetail })));
const WorkersPage = lazy(() => import('@/features/workers/workers-page').then((m) => ({ default: m.WorkersPage })));
const WalletVerifications = lazy(() => import('@/features/wallet/verifications-page').then((m) => ({ default: m.WalletVerifications })));
const DocumentsList = lazy(() => import('@/features/documents/documents-page').then((m) => ({ default: m.DocumentsList })));
const DocumentDetail = lazy(() => import('@/features/documents/document-detail-page').then((m) => ({ default: m.DocumentDetail })));
const RoleTemplates = lazy(() => import('@/features/library/role-templates-page').then((m) => ({ default: m.RoleTemplates })));
const TaskTemplates = lazy(() => import('@/features/library/task-templates-page').then((m) => ({ default: m.TaskTemplates })));
const InventoryTemplates = lazy(() => import('@/features/library/inventory-templates-page').then((m) => ({ default: m.InventoryTemplates })));
const InformationLibrary = lazy(() => import('@/features/library/content-library-page').then((m) => ({ default: m.InformationLibrary })));
const TrainingLibrary = lazy(() => import('@/features/library/content-library-page').then((m) => ({ default: m.TrainingLibrary })));
const PlatformPosts = lazy(() => import('@/features/communications/posts-page').then((m) => ({ default: m.PlatformPosts })));
const ChatsPage = lazy(() => import('@/features/communications/chats-page').then((m) => ({ default: m.ChatsPage })));
const AuditPage = lazy(() => import('@/features/audit/audit-page').then((m) => ({ default: m.AuditPage })));
const SubscriptionsPage = lazy(() => import('@/features/commerce/subscriptions-page').then((m) => ({ default: m.SubscriptionsPage })));
const PackagesPage = lazy(() => import('@/features/commerce/packages-page').then((m) => ({ default: m.PackagesPage })));
const DomainsPage = lazy(() => import('@/features/commerce/domains-page').then((m) => ({ default: m.DomainsPage })));
const TransactionsPage = lazy(() => import('@/features/commerce/transactions-page').then((m) => ({ default: m.TransactionsPage })));
const ProfilePage = lazy(() => import('@/features/profile/profile-page').then((m) => ({ default: m.ProfilePage })));
const SettingsLayout = lazy(() => import('@/features/settings/settings-layout').then((m) => ({ default: m.SettingsLayout })));
const GeneralSettings = lazy(() => import('@/features/settings/general-page').then((m) => ({ default: m.GeneralSettings })));
const SecuritySettings = lazy(() => import('@/features/settings/security-page').then((m) => ({ default: m.SecuritySettings })));
const NotificationSettings = lazy(() => import('@/features/settings/notifications-page').then((m) => ({ default: m.NotificationSettings })));
const AppearanceSettings = lazy(() => import('@/features/settings/appearance-page').then((m) => ({ default: m.AppearanceSettings })));
const SettingsPlaceholder = lazy(() => import('@/features/settings/settings-placeholder').then((m) => ({ default: m.SettingsPlaceholder })));

function PageSuspense({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center py-24">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path={ROUTES.signIn} element={<PageSuspense><SignInPage /></PageSuspense>} />

          {/* Protected */}
          <Route element={<AuthBoundary />}>
            <Route element={<PlatformGate />}>
              <Route element={<RootLayout />}>
                <Route index element={<Navigate to={ROUTES.dashboard} replace />} />

                {/* Dashboard */}
                <Route path="dashboard" element={<PageSuspense><AdminDashboard /></PageSuspense>} />

                {/* Companies */}
                <Route path="companies" element={<PageSuspense><CompaniesList /></PageSuspense>} />
                <Route path="companies/approvals" element={<PageSuspense><CompanyApprovals /></PageSuspense>} />
                <Route path="companies/registration-leads" element={<PageSuspense><RegistrationLeads /></PageSuspense>} />
                <Route path="companies/:id" element={<PageSuspense><CompanyDetail /></PageSuspense>} />

                {/* Workers */}
                <Route path="workers" element={<PageSuspense><WorkersPage /></PageSuspense>} />
                <Route path="wallet-verifications" element={<PageSuspense><WalletVerifications /></PageSuspense>} />

                {/* Documents */}
                <Route path="documents" element={<PageSuspense><DocumentsList /></PageSuspense>} />
                <Route path="documents/:id" element={<PageSuspense><DocumentDetail /></PageSuspense>} />

                {/* Library */}
                <Route path="role-templates" element={<PageSuspense><RoleTemplates /></PageSuspense>} />
                <Route path="global-task-templates" element={<PageSuspense><TaskTemplates /></PageSuspense>} />
                <Route path="global-inventory-templates" element={<PageSuspense><InventoryTemplates /></PageSuspense>} />
                <Route path="information" element={<PageSuspense><InformationLibrary /></PageSuspense>} />
                <Route path="training" element={<PageSuspense><TrainingLibrary /></PageSuspense>} />

                {/* Communications */}
                <Route path="announcements" element={<PageSuspense><PlatformPosts /></PageSuspense>} />
                <Route path="communications/messages" element={<PageSuspense><ChatsPage /></PageSuspense>} />
                <Route path="activities" element={<PageSuspense><AuditPage /></PageSuspense>} />

                {/* Billing */}
                <Route path="billing/subscriptions" element={<PageSuspense><SubscriptionsPage /></PageSuspense>} />
                <Route path="billing/packages" element={<PageSuspense><PackagesPage /></PageSuspense>} />
                <Route path="billing/domains" element={<PageSuspense><DomainsPage /></PageSuspense>} />
                <Route path="billing/purchase-transactions" element={<PageSuspense><TransactionsPage /></PageSuspense>} />

                {/* Audit */}
                <Route path="audit" element={<PageSuspense><AuditPage /></PageSuspense>} />

                {/* Profile */}
                <Route path="profile" element={<PageSuspense><ProfilePage /></PageSuspense>} />

                {/* Settings */}
                <Route path="settings" element={<PageSuspense><SettingsLayout /></PageSuspense>}>
                  <Route index element={<Navigate to="general" replace />} />
                  <Route path="general" element={<PageSuspense><GeneralSettings /></PageSuspense>} />
                  <Route path="security" element={<PageSuspense><SecuritySettings /></PageSuspense>} />
                  <Route path="notifications" element={<PageSuspense><NotificationSettings /></PageSuspense>} />
                  <Route path="appearance" element={<PageSuspense><AppearanceSettings /></PageSuspense>} />
                  <Route path="*" element={<PageSuspense><SettingsPlaceholder /></PageSuspense>} />
                </Route>

                <Route path="*" element={<Navigate to={ROUTES.dashboard} replace />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
