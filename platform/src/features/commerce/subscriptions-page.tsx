import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { Subscription } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { CreditCard, TrendingUp, Clock, XCircle } from 'lucide-react';
import { format } from 'date-fns';

function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy'); } catch { return '—'; }
}

function statusStyle(s: string | undefined) {
  const st = String(s ?? '').toLowerCase();
  if (st === 'active') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
  if (st === 'canceled' || st === 'cancelled') return 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400';
  if (st === 'past_due' || st === 'unpaid') return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

const columns: Column<Subscription>[] = [
  {
    key: 'company_name',
    header: 'Company',
    cell: (s) => <span className="font-medium">{s.company_name || s.company_id || '—'}</span>,
  },
  {
    key: 'plan_tier',
    header: 'Plan',
    cell: (s) => <Badge variant="secondary" className="capitalize">{s.plan_tier || '—'}</Badge>,
    className: 'hidden md:table-cell',
  },
  {
    key: 'status',
    header: 'Status',
    cell: (s) => (
      <Badge variant="secondary" className={`capitalize ${statusStyle(s.status)}`}>
        {s.status || '—'}
      </Badge>
    ),
  },
  {
    key: 'current_period_end',
    header: 'Period ends',
    cell: (s) => <span className="text-sm text-muted-foreground">{fmtDate(s.current_period_end)}</span>,
    className: 'hidden lg:table-cell',
  },
  {
    key: 'created_at',
    header: 'Started',
    cell: (s) => <span className="text-sm text-muted-foreground">{fmtDate(s.created_at)}</span>,
    className: 'hidden xl:table-cell',
  },
];

export function SubscriptionsPage() {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<{ items: Subscription[] }>(api, '/api/platform/subscriptions');
  const items = data?.items ?? [];

  const active = items.filter((s) => s.status === 'active').length;
  const expired = items.filter((s) => ['canceled', 'cancelled', 'past_due'].includes(String(s.status))).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Subscriptions" description="All company subscription records across the platform." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total Subscriptions" value={items.length} icon={<CreditCard className="size-5" />} loading={loading} />
        <StatCard title="Active" value={active} icon={<TrendingUp className="size-5" />} loading={loading} trend={{ label: '+6%', positive: true }} />
        <StatCard title="Inactive / Expired" value={expired} icon={<XCircle className="size-5" />} loading={loading} />
        <StatCard title="Pending" value={items.length - active - expired} icon={<Clock className="size-5" />} loading={loading} />
      </div>
      <div className="rounded-xl border bg-card">
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder="Search by company or plan…"
            searchKeys={['company_name', 'plan_tier', 'status']}
            rowKey={(s) => s.id}
            emptyState={
              <EmptyState
                icon={<CreditCard className="size-6" />}
                title="No subscriptions"
                description="Subscription records will appear when companies activate billing."
              />
            }
          />
        </div>
      </div>
    </div>
  );
}
