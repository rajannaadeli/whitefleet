import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutGrid, Users, Building2, Briefcase, Clock, CalendarOff,
  CalendarDays, RotateCw, Banknote, Timer, CheckSquare,
  CheckCircle2, FileText, Info, GraduationCap, Zap, Package,
  AlertTriangle, TrendingDown, TrendingUp, Landmark,
  Scale, ArrowRightLeft, Rss, MessageCircle, Calendar, StickyNote,
  Grid3X3, Receipt, BarChart3, Settings, User, History,
} from 'lucide-react';
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from '@/components/ui/command';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ROUTES } from '@/lib/constants';

// ─── All searchable nav items ─────────────────────────────────────────────────
const ALL_NAV_ITEMS = [
  { label: 'Dashboard', href: ROUTES.dashboard, icon: LayoutGrid, group: 'Overview' },
  // People
  { label: 'Employees', href: ROUTES.employees, icon: Users, group: 'People' },
  { label: 'Departments', href: ROUTES.departments, icon: Building2, group: 'People' },
  { label: 'Designations', href: ROUTES.designations, icon: Briefcase, group: 'People' },
  // HRM
  { label: 'Attendance', href: ROUTES.attendance, icon: Clock, group: 'HRM' },
  { label: 'Leaves', href: ROUTES.leaves, icon: CalendarOff, group: 'HRM' },
  { label: 'Holidays', href: ROUTES.holidays, icon: CalendarDays, group: 'HRM' },
  { label: 'Shifts', href: ROUTES.shifts, icon: RotateCw, group: 'HRM' },
  { label: 'Payroll', href: ROUTES.payroll, icon: Banknote, group: 'HRM' },
  // Operations
  { label: 'Clock In / Out', href: ROUTES.attendance, icon: Timer, group: 'Operations' },
  { label: "Today's Tasks", href: ROUTES.todayTasks, icon: CheckSquare, group: 'Operations' },
  { label: 'Job Approvals', href: ROUTES.jobApprovals, icon: CheckCircle2, group: 'Operations' },
  // Compliance
  { label: 'Documents', href: ROUTES.documentsLibrary, icon: FileText, group: 'Compliance' },
  { label: 'Information Library', href: ROUTES.informationLibrary, icon: Info, group: 'Compliance' },
  { label: 'Training Library', href: ROUTES.trainingLibrary, icon: GraduationCap, group: 'Compliance' },
  { label: 'Automation', href: ROUTES.complianceAutomation, icon: Zap, group: 'Compliance' },
  // Inventory
  { label: 'Products', href: ROUTES.products, icon: Package, group: 'Inventory' },
  { label: 'Low Stock', href: ROUTES.lowStock, icon: AlertTriangle, group: 'Inventory' },
  // Finance
  { label: 'Expenses', href: ROUTES.expenses, icon: TrendingDown, group: 'Finance' },
  { label: 'Income', href: ROUTES.income, icon: TrendingUp, group: 'Finance' },
  { label: 'Accounts', href: ROUTES.accounts, icon: Landmark, group: 'Finance' },
  { label: 'Balance Sheet', href: ROUTES.balanceSheet, icon: Scale, group: 'Finance' },
  { label: 'Cash Flow', href: ROUTES.cashFlow, icon: ArrowRightLeft, group: 'Finance' },
  // Communications
  { label: 'Social Feed', href: ROUTES.socialFeed, icon: Rss, group: 'Communications' },
  { label: 'Team Chat', href: ROUTES.teamChat, icon: MessageCircle, group: 'Communications' },
  { label: 'Calendar', href: ROUTES.calendar, icon: Calendar, group: 'Communications' },
  { label: 'Notes', href: ROUTES.notes, icon: StickyNote, group: 'Communications' },
  // Roster
  { label: 'Roster Builder', href: ROUTES.roster, icon: Grid3X3, group: 'Roster' },
  // Sales
  { label: 'Invoices', href: ROUTES.invoices, icon: Receipt, group: 'Sales' },
  { label: 'Reports', href: ROUTES.reports, icon: BarChart3, group: 'Sales' },
  // Account
  { label: 'Settings', href: ROUTES.settingsGeneral, icon: Settings, group: 'Account' },
  { label: 'Profile', href: ROUTES.profile, icon: User, group: 'Account' },
];

const RECENT_KEY = 'wf_recent_pages';
const MAX_RECENT = 5;

function getRecentPages(): Array<{ label: string; href: string }> {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

export function trackRecentPage(label: string, href: string) {
  try {
    const recent = getRecentPages().filter(p => p.href !== href);
    recent.unshift({ label, href });
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, MAX_RECENT)));
  } catch {}
}

interface CommandSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandSearch({ open, onOpenChange }: CommandSearchProps) {
  const navigate = useNavigate();
  const [recent, setRecent] = useState<Array<{ label: string; href: string }>>([]);

  useEffect(() => {
    if (open) setRecent(getRecentPages());
  }, [open]);

  const runItem = useCallback((href: string, label: string) => {
    trackRecentPage(label, href);
    navigate(href);
    onOpenChange(false);
  }, [navigate, onOpenChange]);

  // Group nav items by group label
  const groups = ALL_NAV_ITEMS.reduce<Record<string, typeof ALL_NAV_ITEMS>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="overflow-hidden p-0 shadow-xl sm:max-w-[560px]">
        <Command className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:size-5 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:size-4">
          <CommandInput placeholder="Search pages and actions…" autoFocus />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            {/* Recent pages */}
            {recent.length > 0 && (
              <>
                <CommandGroup heading="Recent">
                  {recent.map(page => (
                    <CommandItem
                      key={page.href}
                      value={`recent ${page.label}`}
                      onSelect={() => runItem(page.href, page.label)}
                    >l
                      <History className="size-4 text-muted-foreground" />
                      <span>{page.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator />
              </>
            )}

            {/* All nav groups */}
            {Object.entries(groups).map(([groupLabel, items]) => (
              <CommandGroup key={groupLabel} heading={groupLabel}>
                {items.map(item => (
                  <CommandItem
                    key={item.href}
                    value={`${groupLabel} ${item.label}`}
                    onSelect={() => runItem(item.href, item.label)}
                  >
                    <item.icon className="size-4 text-muted-foreground" />
                    <span>{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
