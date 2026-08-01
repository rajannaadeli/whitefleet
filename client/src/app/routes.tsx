import { lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthBoundary } from './auth-boundary';
import { CompanyGate } from './company-gate';
import { RootLayout } from './layout/root-layout';
import { RequireAdmin, RequireRole } from '@/components/shared/require-admin';
import { ROUTES } from '@/lib/constants';

// ─── Auth pages (eager — small, needed immediately) ───────────────────────
import { SignInPage } from '@/features/auth/sign-in-page';
import { RegisterPage } from '@/features/auth/register-page';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';

// ─── Phase 2 — Dashboard & People ─────────────────────────────────────────
const Dashboard = lazy(() => import('@/features/dashboard/dashboard-page').then(m => ({ default: m.DashboardPage })));
const EmployeesList = lazy(() => import('@/features/people/employees-list-page').then(m => ({ default: m.EmployeesListPage })));
const AllEmployees = lazy(() => import('@/features/people/all-employees-page').then(m => ({ default: m.AllEmployeesPage })));
const EmployeeDetail = lazy(() => import('@/features/people/employee-detail-page').then(m => ({ default: m.EmployeeDetailPage })));


// ─── Phase 3 — Organisation (Removed) ────────────────────────────

// ─── Phase 3 — HRM ────────────────────────────────────────────────────────
const Departments = lazy(() => import('@/features/hrm/departments-page').then(m => ({ default: m.DepartmentsPage })));
const Designations = lazy(() => import('@/features/hrm/designations-page').then(m => ({ default: m.DesignationsPage })));
// const AttendanceOld = lazy(() => import('@/features/hrm/attendance-page-old').then(m => ({ default: m.AttendancePage })));
const Leaves = lazy(() => import('@/features/hrm/leaves-page').then(m => ({ default: m.LeavesPage })));
const Holidays = lazy(() => import('@/features/hrm/holidays-page').then(m => ({ default: m.HolidaysPage })));
const Payroll = lazy(() => import('@/features/hrm/payroll-page').then(m => ({ default: m.PayrollPage })));

// ─── Phase 4 — Operations ─────────────────────────────────────────────────
const Attendance = lazy(() => import('@/features/operations/attendance-page').then(m => ({ default: m.ClockInOutPage })));
const TodayTasks = lazy(() => import('@/features/operations/today-tasks-page').then(m => ({ default: m.TodayTasksPage })));
const JobApprovals = lazy(() => import('@/features/operations/job-approvals-page').then(m => ({ default: m.JobApprovalsPage })));

// ─── Phase 5 — Compliance ─────────────────────────────────────────────────
const DocumentsLibrary = lazy(() => import('@/features/compliance/documents-library-page').then(m => ({ default: m.DocumentsLibraryPage })));
const InformationLibrary = lazy(() => import('@/features/compliance/information-library-page').then(m => ({ default: m.InformationLibraryPage })));
const TrainingLibrary = lazy(() => import('@/features/compliance/training-library-page').then(m => ({ default: m.TrainingLibraryPage })));

// ─── Task Templates ───────────────────────────────────────────────────────
const TaskTemplatesPage = lazy(() => import('@/features/tasks/task-templates-page').then(m => ({ default: m.TaskTemplatesPage })));

// ─── Phase 9 — Roster ─────────────────────────────────────────────────────
const RosterBuilder = lazy(() => import('@/features/roster/roster-builder-page').then(m => ({ default: m.RosterBuilderPage })));

// ─── Assets (Asset Management) ────────────────────────────────────────────
const AssetsPage = lazy(() => import('@/features/assets/assets-page').then(m => ({ default: m.AssetsPage })));
const AssetMapPage = lazy(() => import('@/features/assets/asset-map-page').then(m => ({ default: m.AssetMapPage })));

// ─── Phase 11 — Settings ──────────────────────────────────────────────────
const SettingsPage = lazy(() => import('@/features/settings/settings-page').then(m => ({ default: m.SettingsPage })));
const ProfilePage = lazy(() => import('@/features/settings/profile-page').then(m => ({ default: m.ProfilePage })));


export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public routes */}
        <Route path={ROUTES.signIn} element={<SignInPage />} />
        <Route path={ROUTES.register} element={<RegisterPage />} />
        <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />

        {/* Protected routes */}
        <Route element={<AuthBoundary />}>
          <Route element={<CompanyGate />}>
            {/* RootLayout owns the Suspense boundary — spinner shows in content area only */}
            <Route element={<RootLayout />}>
              <Route index element={<Navigate to={ROUTES.dashboard} replace />} />
              <Route path={ROUTES.dashboard} element={<Dashboard />} />

              {/* People — My Team (deep-linkable drawer at /team/:id) */}
              <Route path={ROUTES.team} element={<EmployeesList />} />
              <Route path={ROUTES.teamMember()} element={<EmployeesList />} />
              <Route path={ROUTES.employees} element={<Navigate to={ROUTES.team} replace />} />
              <Route path={ROUTES.allEmployees} element={<AllEmployees />} />
              <Route path={ROUTES.employeeDetail()} element={<EmployeeDetail />} />

              {/* Organisation — Phase 3 (Removed) */}

              {/* HRM — Phase 3 ✅ */}
              <Route path={ROUTES.departments} element={<RequireAdmin><Departments /></RequireAdmin>} />
              <Route path={ROUTES.designations} element={<RequireAdmin><Designations /></RequireAdmin>} />
              <Route path={ROUTES.attendance} element={<Attendance />} />
              <Route path={ROUTES.leaves} element={<Leaves />} />
              <Route path={ROUTES.holidays} element={<RequireAdmin><Holidays /></RequireAdmin>} />
              {/* Shifts merged into Rosters & Shifts */}
              <Route path={ROUTES.shifts} element={<Navigate to={ROUTES.roster} replace />} />
              <Route path={ROUTES.payroll} element={<RequireRole roles={['admin', 'accountant']}><Payroll /></RequireRole>} />

              {/* Operations — Phase 4 ✅ */}
              <Route path={ROUTES.attendance} element={<Attendance />} />
              <Route path={ROUTES.todayTasks} element={<TodayTasks />} />
              <Route path={ROUTES.jobApprovals} element={<JobApprovals />} />

              {/* Compliance — Phase 5 ✅ */}
              <Route path={ROUTES.documentsLibrary} element={<DocumentsLibrary />} />
              <Route path={ROUTES.informationLibrary} element={<InformationLibrary />} />
              <Route path={ROUTES.trainingLibrary} element={<TrainingLibrary />} />

              {/* Task Templates — Resource Center ✅ */}
              <Route path={ROUTES.taskTemplates} element={<RequireAdmin><TaskTemplatesPage /></RequireAdmin>} />

              {/* Rosters & Shifts — Phase 9 ✅ */}
              <Route path={ROUTES.roster} element={<RosterBuilder />} />

              {/* Assets — Asset Management ✅ */}
              <Route path={ROUTES.assets} element={<RequireAdmin><AssetsPage /></RequireAdmin>} />
              <Route path={ROUTES.assetType()} element={<RequireAdmin><AssetsPage /></RequireAdmin>} />
              <Route path={ROUTES.liveMap} element={<RequireAdmin><AssetMapPage /></RequireAdmin>} />

              {/* Settings — Phase 11 ✅ */}
              <Route path={ROUTES.settingsGeneral} element={<RequireAdmin><SettingsPage /></RequireAdmin>} />
              <Route path={ROUTES.profile} element={<ProfilePage />} />

              {/* Catch-all */}
              <Route path="*" element={<Navigate to={ROUTES.dashboard} replace />} />
            </Route>
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
