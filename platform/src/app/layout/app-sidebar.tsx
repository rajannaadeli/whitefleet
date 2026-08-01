import { useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid, Building, CheckCircle, UserPlus, Users, FileText,
  Shield, CheckSquare, Package, Info, GraduationCap, Megaphone,
  MessageCircle, Activity, CreditCard, Box, Globe, Receipt,
  List, User, Settings, LogOut, ChevronRight, ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/use-auth';
import { ROUTES } from '@/lib/constants';
import { useSidebar } from './sidebar-context';

// ─── Category + item definitions ─────────────────────────────────────────────

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requireRole?: string;
}

interface NavCategory {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: NavItem[];
}

const CATEGORIES: NavCategory[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: LayoutGrid,
    items: [
      { label: 'Dashboard', href: ROUTES.dashboard, icon: LayoutGrid },
    ],
  },
  {
    id: 'companies',
    label: 'Companies',
    icon: Building,
    items: [
      { label: 'Companies', href: ROUTES.companies, icon: Building },
      { label: 'Approvals', href: ROUTES.companiesApprovals, icon: CheckCircle },
      { label: 'Registration Leads', href: ROUTES.companiesRegistrationLeads, icon: UserPlus },
      { label: 'Worker Pool', href: ROUTES.workers, icon: Users },
      { label: 'Document Verifications', href: ROUTES.walletVerifications, icon: ShieldCheck },
    ],
  },
  {
    id: 'library',
    label: 'Library',
    icon: FileText,
    items: [
      { label: 'Documents', href: ROUTES.documents, icon: FileText },
      { label: 'Role Templates', href: ROUTES.roleTemplates, icon: Shield },
      { label: 'Task Templates', href: ROUTES.globalTaskTemplates, icon: CheckSquare },
      { label: 'Inventory Templates', href: ROUTES.globalInventoryTemplates, icon: Package },
      { label: 'Information', href: ROUTES.information, icon: Info },
      { label: 'Training', href: ROUTES.training, icon: GraduationCap },
    ],
  },
  {
    id: 'communications',
    label: 'Communications',
    icon: Megaphone,
    items: [
      { label: 'Platform Posts', href: ROUTES.announcements, icon: Megaphone },
      { label: 'Chats', href: ROUTES.communicationsMessages, icon: MessageCircle },
      { label: 'Activities', href: ROUTES.activities, icon: Activity },
    ],
  },
  {
    id: 'billing',
    label: 'Billing',
    icon: CreditCard,
    items: [
      { label: 'Subscriptions', href: ROUTES.billingSubscriptions, icon: CreditCard },
      { label: 'Packages', href: ROUTES.billingPackages, icon: Box },
      { label: 'Domains', href: ROUTES.billingDomains, icon: Globe },
      { label: 'Transactions', href: ROUTES.billingPurchaseTransactions, icon: Receipt },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    icon: User,
    items: [
      { label: 'Audit Log', href: ROUTES.audit, icon: List, requireRole: 'super_admin' },
      { label: 'Profile', href: ROUTES.profile, icon: User },
      { label: 'Settings', href: ROUTES.settingsGeneral, icon: Settings },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Find which category contains the current route */
function resolveCategoryFromPath(pathname: string): string {
  for (const cat of CATEGORIES) {
    if (cat.items.some(item => pathname.startsWith(item.href))) {
      return cat.id;
    }
  }
  return 'overview';
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AppSidebar() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const { panelOpen, setPanelOpen } = useSidebar();
  const activeCategory = useMemo(() => resolveCategoryFromPath(pathname), [pathname]);
  const currentCategory = CATEGORIES.find(c => c.id === activeCategory) ?? CATEGORIES[0];

  const handleSignOut = async () => {
    await signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  return (
    <TooltipProvider delay={200}>
      <div className="flex h-screen shrink-0">
        {/* ── Icon Rail ───────────────────────────────────────────────────────── */}
        <nav className="flex w-[52px] shrink-0 flex-col items-center gap-1 border-r bg-sidebar py-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building className="size-4" />
          </div>

          <div className="my-1 h-px w-full bg-border" />

          {CATEGORIES.map((cat) => (
            <Tooltip key={cat.id}>
              <TooltipTrigger render={
                <button
                  type="button"
                  onClick={() => {
                    const firstItem = cat.items[0];
                    if (firstItem) navigate(firstItem.href);
                    if (!panelOpen) setPanelOpen(true);
                  }}
                  className={cn(
                    'flex size-9 items-center justify-center rounded-lg transition-all',
                    activeCategory === cat.id
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground'
                  )}
                />
              }>
                <cat.icon className="size-[18px]" />
              </TooltipTrigger>
              <TooltipContent side="right">{cat.label}</TooltipContent>
            </Tooltip>
          ))}

          <div className="flex-1" />

          <div className="shrink-0 border-t py-2 space-y-0.5">
            <Tooltip>
              <TooltipTrigger render={
                <NavLink
                  to={ROUTES.profile}
                  className={({ isActive }) => cn(
                    'flex items-center justify-center mx-2 px-3 py-2 rounded-md transition-colors outline-none',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground'
                  )}
                />
              }>
                <User className="size-4 shrink-0" />
              </TooltipTrigger>
              <TooltipContent side="right">Profile</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger render={
                <NavLink
                  to={ROUTES.settingsGeneral}
                  className={({ isActive }) => cn(
                    'flex items-center justify-center mx-2 px-3 py-2 rounded-md transition-colors outline-none',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                      : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground'
                  )}
                />
              }>
                <Settings className="size-4 shrink-0" />
              </TooltipTrigger>
              <TooltipContent side="right">Settings</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger render={
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex items-center justify-center mx-2 px-3 py-2 rounded-md transition-colors text-muted-foreground hover:bg-destructive/10 hover:text-destructive outline-none"
                  style={{ width: 'calc(100% - 1rem)' }}
                />
              }>
                <LogOut className="size-4 shrink-0" />
              </TooltipTrigger>
              <TooltipContent side="right">Sign out</TooltipContent>
            </Tooltip>
          </div>
        </nav>

        {/* ── Child Panel ─────────────────────────────────────────────────────── */}
        <aside
          className={cn(
            'flex flex-col border-r bg-sidebar transition-all duration-200 ease-in-out overflow-hidden',
            panelOpen ? 'w-52' : 'w-0'
          )}
        >
          <div className="flex h-13 shrink-0 items-center border-b px-3">
            <span className="truncate text-sm font-medium text-foreground">
              WhiteFleet Platform
            </span>
          </div>

          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {currentCategory.label}
            </span>
            <ChevronRight className="size-3 text-muted-foreground" />
          </div>
          <div className="mx-4 h-px bg-border" />

          <div className="flex-1 overflow-y-auto py-2">
            {currentCategory.items.map((item) => (
              <NavLink key={item.href} to={item.href}>
                {({ isActive }) => (
                  <div
                    className={cn(
                      'flex items-center gap-2.5 mx-2 px-3 py-2 rounded-md text-sm transition-colors mb-0.5',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                        : 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground'
                    )}
                  >
                    <item.icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                )}
              </NavLink>
            ))}
          </div>
        </aside>
      </div>
    </TooltipProvider>
  );
}
