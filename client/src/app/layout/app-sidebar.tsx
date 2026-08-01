import { useState, useMemo, useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LogoutConfirmModal } from '@/components/shared/logout-confirm-modal';
import {
  LayoutGrid,
  Users, CheckSquare, CheckCircle2, Map,
  User2, CalendarRange, ClipboardList, Boxes,
  FileText, Info, GraduationCap,
  CalendarOff, CalendarDays, Banknote,
  Building2, Briefcase,
  Settings, User, LogOut,
  ChevronRight, ChevronDown, ChevronUp, Building,
  ChevronsUp,
  CalendarCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useRole } from '@/hooks/use-role';
import { ROUTES } from '@/lib/constants';
import { useSidebar } from './sidebar-context';

// ─── Nav structure ────────────────────────────────────────────────────────────

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
  defaultOpen?: boolean;
}

function buildSections(perms: ReturnType<typeof useRole>): NavSection[] {
  const { isAdmin, isAccountant, canViewPayroll, canManageHolidays, canAccessCompliance } = perms;

  const sections: NavSection[] = [];



  // Operations
  if (!isAccountant) {
    sections.push({
      id: 'operations',
      label: 'Operations',
      icon: CheckSquare,
      defaultOpen: true,
      items: [
        // { label: 'Attendance', href: ROUTES.attendance, icon: Clock },
        { label: 'My Team', href: ROUTES.team, icon: Users },
        { label: 'Attendance', href: ROUTES.attendance, icon: CalendarCheck },
        ...(isAdmin ? [{ label: 'Live Map', href: ROUTES.liveMap, icon: Map }] : []),
        { label: 'Tasks', href: ROUTES.todayTasks, icon: CheckSquare },
        { label: 'Job Approvals', href: ROUTES.jobApprovals, icon: CheckCircle2 },
        ...(isAdmin ? [{ label: 'Task Templates', href: ROUTES.taskTemplates, icon: ClipboardList }] : []),
        { label: 'Rosters & Shifts', href: ROUTES.roster, icon: CalendarRange },
        ...(isAdmin ? [{ label: 'Assets', href: ROUTES.assets, icon: Boxes }] : []),
      ],
    });
  }

  // Workforce
  if (!isAccountant) {
    sections.push({
      id: 'workforce',
      label: 'Workforce',
      icon: Users,
      defaultOpen: true,
      items: [
        ...(isAdmin ? [
          { label: 'All Employees', href: ROUTES.allEmployees, icon: User2 },
          { label: 'Departments', href: ROUTES.departments, icon: Building2 },
          { label: 'Designations', href: ROUTES.designations, icon: Briefcase },
          { label: 'Leaves', href: ROUTES.leaves, icon: CalendarOff },
        ] : []),
      ],
    });
  }

  // Payroll
  if (canManageHolidays || canViewPayroll) {
    sections.push({
      id: 'payroll',
      label: 'Payroll',
      icon: Banknote,
      items: [
        ...(canManageHolidays ? [{ label: 'Holidays', href: ROUTES.holidays, icon: CalendarDays }] : []),
        ...(canViewPayroll ? [{ label: 'Timesheets & Payroll', href: ROUTES.payroll, icon: Banknote }] : []),
      ],
    });
  }

  // Compliance libraries — these feed designation requirements
  if (canAccessCompliance) {
    sections.push({
      id: 'compliance',
      label: 'Compliance',
      icon: FileText,
      items: [
        { label: 'Documents', href: ROUTES.documentsLibrary, icon: FileText },
        { label: 'Information', href: ROUTES.informationLibrary, icon: Info },
        { label: 'Training', href: ROUTES.trainingLibrary, icon: GraduationCap },
      ],
    });
  }

  return sections;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isPathActive(currentPath: string, targetPath: string): boolean {
  if (currentPath === targetPath) return true;
  if (currentPath.startsWith(targetPath + '/')) return true;
  return false;
}

function resolveSectionFromPath(pathname: string, sections: NavSection[]): string | null {
  for (const section of sections) {
    if (section.items.some(item => isPathActive(pathname, item.href))) {
      return section.id;
    }
  }
  return null;
}

function buildInitialOpen(pathname: string, sections: NavSection[]): Set<string> {
  const open = new Set<string>();
  const active = resolveSectionFromPath(pathname, sections);
  if (active) open.add(active);
  sections.filter(s => s.defaultOpen).forEach(s => open.add(s.id));
  return open;
}

// ─── Sidebar component ────────────────────────────────────────────────────────

export function AppSidebar() {
  const { signOut, user } = useAuth();
  const { companyName, companyLogo } = useCompany();
  const { isAdmin, isSupervisor, isAccountant } = useRole();
  const perms = useRole();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { collapsed, setCollapsed } = useSidebar();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const sections = useMemo(() => buildSections(perms), [perms]);

  const [openSections, setOpenSections] = useState<Set<string>>(
    () => buildInitialOpen(pathname, sections),
  );

  const toggleSection = useCallback((id: string) => {
    setOpenSections(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const collapseAll = useCallback(() => {
    setOpenSections(new Set());
  }, []);


  const activeSection = useMemo(() => resolveSectionFromPath(pathname, sections), [pathname, sections]);

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  return (
    <TooltipProvider delay={200}>
      <nav
        className={cn(
          'relative flex flex-col border-r bg-sidebar h-screen shrink-0 transition-[width] duration-[400ms] ease-in-out',
          collapsed ? 'w-[52px]' : 'w-60'
        )}
      >
        {/* ── COLLAPSED VIEW ── */}
        <div
          className={cn(
            'absolute inset-0 flex flex-col items-center gap-0.5 py-3 transition-opacity duration-[400ms] ease-in-out w-[52px]',
            collapsed ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none z-0'
          )}
        >
          {/* Logo */}
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground mb-1 shrink-0"
          >
            {companyLogo
              ? <img src={companyLogo} alt={companyName} className="size-5 rounded object-cover" />
              : <Building className="size-4" />
            }
          </button>

          <div className="my-1 h-px w-8 bg-border shrink-0" />

          {/* Dashboard */}
          <Tooltip>
            <TooltipTrigger>
              <NavLink
                to={ROUTES.dashboard}
                className={({ isActive }) => cn(
                  'flex size-9 items-center justify-center rounded-lg transition-colors shrink-0',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                )}
              >
                <LayoutGrid className="size-[18px]" />
              </NavLink>
            </TooltipTrigger>
            <TooltipContent side="right">Dashboard</TooltipContent>
          </Tooltip>

          {/* Section icons */}
          <div className="flex-1 overflow-y-auto w-full flex flex-col items-center gap-0.5 no-scrollbar">
            {sections.map(section => {
              const isActive = section.id === activeSection;
              return (
                <Tooltip key={section.id}>
                  <TooltipTrigger>
                    <button
                      type="button"
                      onClick={() => {
                        setCollapsed(false);
                        setOpenSections(prev => {
                          const next = new Set(prev);
                          next.add(section.id);
                          return next;
                        });
                        const first = section.items[0];
                        if (first) navigate(first.href);
                      }}
                      className={cn(
                        'flex size-9 items-center justify-center rounded-lg transition-colors shrink-0',
                        isActive
                          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                          : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                      )}
                    >
                      <section.icon className="size-[18px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right">{section.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          <div className="shrink-0 flex flex-col gap-1 items-center px-2 py-2 border-t w-full">
            {isAdmin && (
              <Tooltip>
                <TooltipTrigger>
                  <NavLink
                    to={ROUTES.settingsGeneral}
                    className={({ isActive }) => cn(
                      'flex size-9 items-center justify-center rounded-lg transition-colors shrink-0',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                        : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                    )}
                  >
                    <Settings className="size-[18px]" />
                  </NavLink>
                </TooltipTrigger>
                <TooltipContent side="right">Settings</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger>
                <NavLink
                  to={ROUTES.profile}
                  className={({ isActive }) => cn(
                    'flex size-9 items-center justify-center rounded-lg transition-colors shrink-0',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                  )}
                >
                  <User className="size-[18px]" />
                </NavLink>
              </TooltipTrigger>
              <TooltipContent side="right">Profile</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger>
                <button
                  type="button"
                  onClick={() => setLogoutOpen(true)}
                  className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors shrink-0"
                >
                  <LogOut className="size-[18px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right" className="text-destructive">Sign out</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* ── EXPANDED VIEW ── */}
        <div
          className={cn(
            'absolute inset-0 flex flex-col transition-opacity duration-[400ms] ease-in-out w-60',
            collapsed ? 'opacity-0 pointer-events-none z-0' : 'opacity-100 z-10'
          )}
        >
          {/* Header */}
          <div className="flex h-[49px] shrink-0 items-center gap-3 border-b px-4">
            {companyLogo ? (
              <img src={companyLogo} alt={companyName} className="size-7 rounded object-cover shrink-0" />
            ) : (
              <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shrink-0">
                <Building className="size-4" />
              </div>
            )}
            <div className="flex flex-col min-w-0 flex-1">
              <span className="truncate text-sm font-semibold">{companyName || 'Company'}</span>
            </div>
            <Tooltip>
              {openSections.size > 0 ? (
                <TooltipTrigger>
                  <button
                    type="button"
                    onClick={collapseAll}
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground shrink-0"
                  >
                    <ChevronsUp className="size-4 shrink-0 text-primary" />
                  </button>
                </TooltipTrigger>
              ) : (
                <div />
              )}
              <TooltipContent side="right">Collapse sidebar</TooltipContent>
            </Tooltip>

          </div>

          <div className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar flex flex-col gap-2">
            <NavLink
              to={ROUTES.dashboard}
              className={({ isActive }) => cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                  : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
              )}
            >
              <LayoutGrid className="size-4 shrink-0" />
              <span>Dashboard</span>
            </NavLink>

            {sections.map(section => {
              const isOpen = openSections.has(section.id);
              const isSectionActive = section.id === activeSection;

              return (
                <div key={section.id} className="shrink-0 relative">
                  <button
                    type="button"
                    onClick={() => toggleSection(section.id)}
                    className={cn(
                      'flex w-full items-center justify-between rounded-md px-2.5 py-2 transition-colors',
                      'text-xs font-semibold tracking-wider',
                      isSectionActive && !isOpen
                        ? 'text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                      'hover:bg-sidebar-accent/30',
                      isOpen && 'bg-accent/40'
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <section.icon className="size-4 shrink-0" />
                      <span className='font-medium text-sm'>{section.label}</span>
                    </div>
                    {isOpen
                      ? <ChevronDown className="size-3.5 shrink-0" />
                      : <ChevronRight className="size-3.5 shrink-0" />
                    }
                  </button>

                  {isOpen && (
                    <div className="mt-0.5 mb-1 flex flex-col gap-0.5 relative ml-5">
                      <div className='border-l border-dashed border-black/30 h-full absolute -left-0.5'></div>
                      {section.items.map(item => (
                        <NavLink
                          key={item.href + item.label}
                          to={item.href}
                          className={({ isActive }) => cn(
                            'flex items-center gap-2.5 rounded-md pl-5 pr-2.5 py-1.5 text-sm transition-colors',
                            isActive
                              ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                              : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                          )}
                        >
                          <item.icon className="size-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Footer — collapsible profile section */}
          <div className="shrink-0 border-t flex flex-col">
            <button
              type="button"
              onClick={() => setProfileOpen(prev => !prev)}
              className="px-2.5 pt-3 pb-2 flex items-center gap-3 hover:bg-sidebar-accent/30 transition-colors w-full text-left cursor-pointer"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">
                {user?.user_metadata?.email?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="truncate text-[12px] font-medium leading-none">{user?.user_metadata?.first_name} {user?.user_metadata?.last_name}</span>
                <div className="flex items-center gap-2">
                  <span className="truncate text-xs text-muted-foreground leading-none">{user?.email}</span>
                  {isAdmin ? (
                    <span className="inline-flex items-center rounded border px-1 py-0.5 text-[9px] font-medium leading-none bg-blue-100 text-blue-700 border-blue-200 uppercase tracking-wider">Admin</span>
                  ) : isSupervisor ? (
                    <span className="inline-flex items-center rounded border px-1 py-0.5 text-[8px] font-medium leading-none bg-purple-100 text-purple-700 border-purple-200 uppercase tracking-wider">Supervisor</span>
                  ) : isAccountant ? (
                    <span className="inline-flex items-center rounded border px-1 py-0.5 text-[8px] font-medium leading-none bg-emerald-100 text-emerald-700 border-emerald-200 uppercase tracking-wider">Accountant</span>
                  ) : null}
                </div>
              </div>
              {profileOpen
                ? <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                : <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
              }
            </button>

            <div
              className={cn(
                'overflow-hidden transition-all duration-200 ease-in-out',
                profileOpen ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'
              )}
            >
              <div className="px-2 pb-2 flex flex-col gap-0.5">
                {isAdmin && (
                  <NavLink
                    to={ROUTES.settingsGeneral}
                    className={({ isActive }) => cn(
                      'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                        : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                    )}
                  >
                    <Settings className="size-4 shrink-0" />
                    <span>Settings</span>
                  </NavLink>
                )}
                <NavLink
                  to={ROUTES.profile}
                  className={({ isActive }) => cn(
                    'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                      : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground',
                  )}
                >
                  <User className="size-4 shrink-0" />
                  <span>Profile</span>
                </NavLink>
                <button
                  type="button"
                  onClick={() => setLogoutOpen(true)}
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors w-full"
                >
                  <LogOut className="size-4 shrink-0" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>

      <LogoutConfirmModal open={logoutOpen} onOpenChange={setLogoutOpen} onConfirm={handleSignOut} />
    </TooltipProvider>
  );
}
