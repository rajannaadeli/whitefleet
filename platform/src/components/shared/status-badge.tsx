import { Badge } from '@/components/ui/badge';
import { BILLING_LABELS, REGISTRATION_LABELS } from '@/lib/constants';
import { cn } from '@/lib/utils';

const BILLING_COLORS: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  unpaid: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  suspended: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  canceled: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400',
};

const REGISTRATION_COLORS: Record<string, string> = {
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  pending_review: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
};

export function BillingBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn('border-0 font-medium', BILLING_COLORS[status] ?? 'bg-muted text-muted-foreground')}
    >
      {BILLING_LABELS[status] ?? status}
    </Badge>
  );
}

export function RegistrationBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="secondary"
      className={cn('border-0 font-medium', REGISTRATION_COLORS[status] ?? 'bg-muted text-muted-foreground')}
    >
      {REGISTRATION_LABELS[status] ?? status}
    </Badge>
  );
}

export function GenericBadge({ label, color }: { label: string; color?: string }) {
  return (
    <Badge variant="secondary" className={cn('border-0 font-medium', color)}>
      {label}
    </Badge>
  );
}
