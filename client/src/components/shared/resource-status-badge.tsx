import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type ResourceStatus = 'start' | 'pause' | 'stop' | string | null | undefined;

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  start:    { label: 'Active',   className: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' },
  active:   { label: 'Active',   className: 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' },
  pause:    { label: 'Paused',   className: 'bg-amber-500/15 text-amber-600 border-amber-500/30' },
  stop:     { label: 'Inactive', className: 'bg-muted text-muted-foreground border-border' },
  inactive: { label: 'Inactive', className: 'bg-muted text-muted-foreground border-border' },
};

interface ResourceStatusBadgeProps {
  status: ResourceStatus;
  className?: string;
}

export function ResourceStatusBadge({ status, className }: ResourceStatusBadgeProps) {
  const key = status ?? 'stop';
  const cfg = STATUS_MAP[key] ?? STATUS_MAP.stop;
  return (
    <Badge
      variant="outline"
      className={cn('text-xs font-medium', cfg.className, className)}
    >
      {cfg.label}
    </Badge>
  );
}
