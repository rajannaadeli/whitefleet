import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// ─── Status vocabulary across the WhiteFleet client ──────────────────────────
//
// Resource status (document library, training, roles, groups, task templates):
//   'start' | 'pause' | 'stop'
//
// Employee / membership status:
//   'active' | 'inactive' | 'pending'
//
// Document submission (worker's submitted documents):
//   'pending' | 'submitted' | 'approved' | 'rejected' | 'expired'
//
// Task instance status:
//   'pending' | 'in_progress' | 'completed' | 'cancelled'
//
// Leave request status:
//   'pending' | 'approved' | 'rejected'
//
// Compliance flow status:
//   'draft' | 'production' | 'paused'
//
// ─────────────────────────────────────────────────────────────────────────────

type ColorClass = string;

const STATUS_COLORS: Record<string, ColorClass> = {
  // Green — active / good / complete
  start: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  completed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  production: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',

  // Amber — pending / in-progress / paused
  pause: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  submitted: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  in_progress: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  draft: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',

  // Red — error / rejected / stopped / expired
  stop: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  expired: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',

  // Grey — inactive / unknown / paused flow
  inactive: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400',
  paused: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400',
  cancelled_flow: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400',
};

const STATUS_LABELS: Record<string, string> = {
  start: 'Active',
  pause: 'Paused',
  stop: 'Stopped',
  active: 'Active',
  inactive: 'Inactive',
  pending: 'Pending',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  expired: 'Expired',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  draft: 'Draft',
  production: 'Live',
  paused: 'Paused',
};

interface StatusBadgeProps {
  /** The raw status string from the server */
  status: string;
  /** Optional override label. If omitted, uses the STATUS_LABELS map. */
  label?: string;
  className?: string;
}

/**
 * Unified status badge for all workforce-management status values.
 *
 * Automatically maps server status strings to readable labels and colors.
 * The server uses 'start' / 'pause' / 'stop' for resource status,
 * and human-readable strings for other status types.
 *
 * Usage:
 *   <StatusBadge status={role.status ?? 'stop'} />
 *   <StatusBadge status="pending" />
 *   <StatusBadge status="approved" label="Verified" />
 */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const colorClass = STATUS_COLORS[status] ?? 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900/30 dark:text-zinc-400';
  const displayLabel = label ?? STATUS_LABELS[status] ?? status;

  return (
    <Badge
      variant="secondary"
      className={cn('border-0 font-medium capitalize', colorClass, className)}
    >
      {displayLabel}
    </Badge>
  );
}
