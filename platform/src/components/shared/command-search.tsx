import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Building2, FileText, CheckCircle2, UserPlus, Users, Shield, CheckSquare, Package, Info, GraduationCap, Megaphone, MessageCircle, Activity, CreditCard, Box, Globe, Receipt, List, User, Settings } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { NAV_CATEGORIES, ROUTES } from '@/lib/constants';
import { usePlatformSession } from '@/hooks/use-platform-session';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  building: Building2,
  'check-circle': CheckCircle2,
  'user-plus': UserPlus,
  users: Users,
  'file-text': FileText,
  shield: Shield,
  'check-square': CheckSquare,
  package: Package,
  info: Info,
  'graduation-cap': GraduationCap,
  megaphone: Megaphone,
  'message-circle': MessageCircle,
  activity: Activity,
  'credit-card': CreditCard,
  box: Box,
  globe: Globe,
  receipt: Receipt,
  list: List,
  user: User,
  settings: Settings,
};

export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { role } = usePlatformSession();
  const [recent, setRecent] = useState<{ label: string; href: string }[]>(() => {
    try {
      const stored = localStorage.getItem('platform_recent');
      if (stored) return JSON.parse(stored).slice(0, 5);
    } catch {
      // Ignore
    }
    return [];
  });

  const handleSelect = (href: string, label: string) => {
    navigate(href);
    onOpenChange(false);
    
    // Save to recent
    setRecent((prev) => {
      const updated = [{ label, href }, ...prev.filter((item) => item.href !== href)].slice(0, 5);
      localStorage.setItem('platform_recent', JSON.stringify(updated));
      return updated;
    });
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, settings, and more..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        
        {recent.length > 0 && (
          <CommandGroup heading="Recent">
            {recent.map((item) => (
              <CommandItem key={`recent-${item.href}`} onSelect={() => handleSelect(item.href, item.label)}>
                <Search className="mr-2 size-4 text-muted-foreground" />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandGroup heading="Quick Actions">
           <CommandItem onSelect={() => handleSelect(ROUTES.companies, 'View Companies')}>
             <Building2 className="mr-2 size-4 text-muted-foreground" />
             View Companies
           </CommandItem>
           <CommandItem onSelect={() => handleSelect(ROUTES.companiesApprovals, 'Review Approvals')}>
             <CheckCircle2 className="mr-2 size-4 text-muted-foreground" />
             Review Approvals
           </CommandItem>
           <CommandItem onSelect={() => handleSelect(ROUTES.billingSubscriptions, 'Go to Billing')}>
             <CreditCard className="mr-2 size-4 text-muted-foreground" />
             Go to Billing
           </CommandItem>
        </CommandGroup>

        {NAV_CATEGORIES.map((category) => (
          <CommandGroup key={category.id} heading={category.label}>
            {category.items
              .filter((item) => !item.requireRole || item.requireRole === role)
              .map((item) => {
                const Icon = item.icon ? ICON_MAP[item.icon] : null;
                return (
                  <CommandItem key={item.href} onSelect={() => handleSelect(item.href, item.label)}>
                    {Icon && <Icon className="mr-2 size-4 text-muted-foreground" />}
                    {item.label}
                  </CommandItem>
                );
              })}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
}
