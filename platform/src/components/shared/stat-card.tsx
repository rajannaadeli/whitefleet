import { type ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: ReactNode;
  icon: ReactNode;
  trend?: { label: string; positive: boolean };
  className?: string;
  loading?: boolean;
}

export function StatCard({ title, value, icon, trend, className, loading }: StatCardProps) {
  return (
    <Card className={cn('relative overflow-hidden', className)}>
      <CardContent className="flex items-center gap-4 p-6">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{title}</p>
          <div className="flex items-baseline gap-2">
            <p className={cn('text-2xl font-semibold tabular-nums', loading && 'text-muted-foreground')}>
              {loading ? '—' : value}
            </p>
            {trend && (
              <Badge
                variant="secondary"
                className={cn(
                  'text-xs',
                  trend.positive
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
                )}
              >
                {trend.label}
              </Badge>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
