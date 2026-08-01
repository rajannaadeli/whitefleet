import { useState, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Search, Bell, PanelLeftClose, PanelLeftOpen, LogOut, User, Settings } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink,
  BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommandSearch } from '@/components/shared/command-search';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { ROUTES } from '@/lib/constants';
import { useSidebar } from './sidebar-context';
import { LogoutConfirmModal } from '@/components/shared/logout-confirm-modal';

const BREADCRUMB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  employees: 'Employees',
  add: 'Add',
  edit: 'Edit',
  hrm: 'HRM',
  departments: 'Departments',
  designations: 'Designations',
  attendance: 'Attendance',
  leaves: 'Leaves',
  holidays: 'Holidays',
  shifts: 'Shifts',
  payroll: 'Payroll',
  operations: 'Operations',
  'clock-in-out': 'Clock In / Out',
  'today-tasks': "Today's Tasks",
  'job-approvals': 'Job Approvals',
  compliance: 'Compliance',
  documents: 'Documents',
  information: 'Information',
  training: 'Training',
  automation: 'Automation',
  inventory: 'Inventory',
  products: 'Products',
  'low-stock': 'Low Stock',
  finance: 'Finance',
  expenses: 'Expenses',
  income: 'Income',
  accounts: 'Accounts',
  'balance-sheet': 'Balance Sheet',
  'cash-flow': 'Cash Flow',
  communications: 'Communications',
  feed: 'Social Feed',
  chat: 'Team Chat',
  calendar: 'Calendar',
  notes: 'Notes',
  roster: 'Roster',
  sales: 'Sales',
  invoices: 'Invoices',
  reports: 'Reports',
  settings: 'Settings',
  general: 'General',
  profile: 'Profile',
};

function segmentLabel(segment: string): string {
  return BREADCRUMB_LABELS[segment] ?? segment.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInitials(name?: string | null): string {
  if (!name?.trim()) return 'U';
  return name.trim().split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';
}

// Detect OS for keyboard shortcut display
const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);

export function AppHeader() {
  const { pathname } = useLocation();
  const segments = pathname.split('/').filter(Boolean);
  const [searchOpen, setSearchOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const { signOut } = useAuth();
  const { name, email, profilePhoto, role, allCompanies, companyId, companyName, switchCompany } = useCompany();
  const navigate = useNavigate();
  const { collapsed, setCollapsed } = useSidebar();

  // ⌘K / Ctrl+K global shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  return (
    <TooltipProvider delay={200}>
      <header className="flex h-13 shrink-0 items-center gap-2 border-b bg-background px-3">
        {/* Collapse toggle — left of breadcrumb */}
        <Tooltip>
          <TooltipTrigger render={
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0 text-muted-foreground"
              onClick={() => setCollapsed(v => !v)}
            />
          }>
            {collapsed
              ? <PanelLeftOpen className="size-4" />
              : <PanelLeftClose className="size-4" />
            }
          </TooltipTrigger>
          <TooltipContent>{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" className="h-4" />

        {/* Breadcrumb — flex-1 */}
        <Breadcrumb className="flex-1 min-w-0">
          <BreadcrumbList>
            {segments.map((seg, idx) => {
              const isLast = idx === segments.length - 1;
              const href = '/' + segments.slice(0, idx + 1).join('/');
              const isUuid = /^[0-9a-f-]{30,}$/.test(seg) || /^\d{5,}$/.test(seg);
              const displayLabel = isUuid ? 'Detail' : segmentLabel(seg);

              return (
                <span key={href} className="flex items-center gap-1.5">
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="font-medium">{displayLabel}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink render={<Link to={href} />}>
                        {displayLabel}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast && <BreadcrumbSeparator />}
                </span>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>

        {/* Right slot */}
        <div className="flex items-center gap-1.5">
          {/* Search trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className={cn(
              'flex h-8 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm text-muted-foreground',
              'hover:bg-muted/80 hover:text-foreground transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
            )}
          >
            <Search className="size-3.5" />
            <span className="hidden sm:inline text-xs">Search…</span>
            <Separator orientation="vertical" className="mx-0.5 h-4 hidden sm:block" />
            <kbd className="hidden sm:inline pointer-events-none select-none rounded border bg-background px-1 py-0.5 font-mono text-[10px] font-medium shadow-sm">
              {isMac ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>

          {/* Notifications */}
          <Tooltip>
            <TooltipTrigger render={
              <Button variant="ghost" size="icon" className="size-8 relative" />
            }>
              <Bell className="size-4" />
            </TooltipTrigger>
            <TooltipContent>Notifications</TooltipContent>
          </Tooltip>

          {/* Company Switcher (only if multiple companies) */}
          {allCompanies && allCompanies.length > 1 && (
            <DropdownMenu>
              <DropdownMenuTrigger render={
                <button type="button" className="flex h-8 items-center gap-2 rounded-md border bg-muted/40 px-3 text-sm font-medium hover:bg-muted/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="truncate max-w-[150px]">{companyName}</span>
                  <span className="text-muted-foreground text-[10px]">▼</span>
                </button>
              } />
              <DropdownMenuContent className="w-56" align="end">
                {allCompanies.map(c => (
                  <DropdownMenuItem 
                    key={c.id} 
                    className="flex items-center justify-between"
                    onClick={(e) => {
                      if (c.isReleased) {
                        e.preventDefault();
                      } else {
                        switchCompany(c.id);
                      }
                    }}
                    disabled={c.isReleased}
                  >
                    <span className="truncate">{c.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {c.isReleased && <Badge variant="outline" className="text-[10px] px-1 h-4 text-destructive border-destructive">Released</Badge>}
                      {c.id === companyId && <span className="text-primary text-xs">✓</span>}
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* User profile dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger render={
              <button type="button" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring ml-1" />
            }>
              <Avatar className="size-8 rounded-lg">
                <AvatarImage src={profilePhoto ?? undefined} alt={name} />
                <AvatarFallback className="rounded-lg bg-primary text-primary-foreground text-xs font-semibold">
                  {getInitials(name)}
                </AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64 rounded-lg" side="bottom" align="end" sideOffset={6}>
              <div className="flex items-center gap-3 px-3 py-2.5">
                <Avatar className="size-9 rounded-lg">
                  <AvatarImage src={profilePhoto ?? undefined} alt={name} />
                  <AvatarFallback className="rounded-lg bg-primary text-primary-foreground text-xs font-semibold">
                    {getInitials(name)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-xs text-muted-foreground">{email}</span>
                </div>
                <Badge variant="secondary" className="text-xs capitalize shrink-0">{role}</Badge>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate(ROUTES.profile)}>
                <User className="mr-2 size-4" /> Profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(ROUTES.settingsGeneral)}>
                <Settings className="mr-2 size-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setLogoutModalOpen(true)}
              >
                <LogOut className="mr-2 size-4" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Global Command Search */}
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />

      {/* Logout Confirmation */}
      <LogoutConfirmModal
        open={logoutModalOpen}
        onOpenChange={setLogoutModalOpen}
        onConfirm={handleSignOut}
      />
    </TooltipProvider>
  );
}
