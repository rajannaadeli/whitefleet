import { useState, useEffect } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { Search, Bell, LogOut, User, Settings, PanelLeft } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ROUTES } from '@/lib/constants';
import { useAuth } from '@/hooks/use-auth';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { CommandSearch } from '@/components/shared/command-search';
import { useSidebar } from './sidebar-context';
import { cn } from '@/lib/utils';
import { LogoutConfirmModal } from '@/components/shared/logout-confirm-modal';

const BREADCRUMB_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  sales: 'Sales',
  analytics: 'Analytics',
  companies: 'Companies',
  approvals: 'Approvals',
  'registration-leads': 'Registration Leads',
  workers: 'Workers',
  announcements: 'Platform Posts',
  documents: 'Documents',
  'role-templates': 'Role Templates',
  'global-task-templates': 'Task Templates',
  'global-inventory-templates': 'Inventory Templates',
  information: 'Information',
  training: 'Training',
  billing: 'Billing',
  subscriptions: 'Subscriptions',
  packages: 'Packages',
  domains: 'Domains',
  'purchase-transactions': 'Transactions',
  audit: 'Audit Log',
  activities: 'Activities',
  profile: 'Profile',
  settings: 'Settings',
  general: 'General',
  security: 'Security',
  notifications: 'Notifications',
  appearance: 'Appearance',
  communications: 'Communications',
  messages: 'Messages',
  'connected-apps': 'Connected Apps',
};

function segmentLabel(segment: string): string {
  return BREADCRUMB_LABELS[segment] ?? segment.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getInitials(email: string): string {
  const name = email.split('@')[0] ?? '';
  return name.slice(0, 2).toUpperCase();
}

// Detect OS for keyboard shortcut display
const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);

export function AppHeader() {
  const { pathname } = useLocation();
  const segments = pathname.split('/').filter(Boolean);
  const { user, signOut } = useAuth();
  const { email, role } = usePlatformSession();
  const navigate = useNavigate();
  const [commandOpen, setCommandOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const { panelOpen, setPanelOpen } = useSidebar();

  const initials = getInitials(user?.email ?? email);

  // ⌘K / Ctrl+K global shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandOpen(true);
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
              onClick={() => setPanelOpen(v => !v)}
            />
          }>
            <PanelLeft className={cn('size-4 transition-transform', !panelOpen && 'rotate-180')} />
          </TooltipTrigger>
          <TooltipContent>{panelOpen ? 'Collapse sidebar' : 'Expand sidebar'}</TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" className="h-4" />

        {/* Breadcrumb — center/left */}
        <Breadcrumb className="flex-1 min-w-0">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to={ROUTES.dashboard} />}>
                Platform
              </BreadcrumbLink>
            </BreadcrumbItem>
            {segments.map((seg, idx) => {
              const isLast = idx === segments.length - 1;
              const href = '/' + segments.slice(0, idx + 1).join('/');
              const isUuid = /^[0-9a-f-]{36}$/.test(seg);
              const displayLabel = isUuid ? 'Detail' : segmentLabel(seg);

              return (
                <span key={href} className="flex items-center gap-1.5">
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="font-medium">{displayLabel}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink render={<Link to={href} />}>
                        {displayLabel}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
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
            onClick={() => setCommandOpen(true)}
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
            <TooltipTrigger
              render={<Button variant="ghost" size="icon" className="size-8 relative" />}
            >
              <Bell className="size-4" />
            </TooltipTrigger>
            <TooltipContent>Notifications</TooltipContent>
          </Tooltip>

          {/* User avatar dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <Avatar className="size-8 cursor-pointer rounded-lg border bg-primary/10 transition-opacity hover:opacity-80">
                    <AvatarFallback className="text-xs font-semibold text-primary">{initials}</AvatarFallback>
                  </Avatar>
                </button>
              }
            />
            <DropdownMenuContent className="w-64 rounded-lg" side="bottom" align="end" sideOffset={6}>
              <div className="flex items-center gap-3 px-3 py-2.5">
                <Avatar className="size-9 rounded-lg border bg-primary/10">
                  <AvatarFallback className="text-xs font-semibold text-primary">{initials}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{user?.email ?? email}</span>
                  <span className="truncate text-xs text-muted-foreground capitalize">{role.replace('_', ' ')}</span>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate(ROUTES.profile)}>
                <User className="mr-2 size-4" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(ROUTES.settingsGeneral)}>
                <Settings className="mr-2 size-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => setLogoutModalOpen(true)}
              >
                <LogOut className="mr-2 size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Global Command Search */}
      <CommandSearch open={commandOpen} onOpenChange={setCommandOpen} />

      {/* Logout Confirmation */}
      <LogoutConfirmModal
        open={logoutModalOpen}
        onOpenChange={setLogoutModalOpen}
        onConfirm={handleSignOut}
      />
    </TooltipProvider>
  );
}
