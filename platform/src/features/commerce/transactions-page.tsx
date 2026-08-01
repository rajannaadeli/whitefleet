import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { Transaction } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Receipt } from 'lucide-react';
import { format } from 'date-fns';

function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy, HH:mm'); } catch { return '—'; }
}

const columns: Column<Transaction>[] = [
  {
    key: 'id',
    header: 'Transaction ID',
    cell: (t) => <span className="font-mono text-xs">{t.id.slice(0, 12)}…</span>,
  },
  {
    key: 'amount',
    header: 'Amount',
    cell: (t) => (
      <span className="font-medium font-mono">
        {t.amount != null ? `${t.currency ?? 'AUD'} ${Number(t.amount / 100).toFixed(2)}` : '—'}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    cell: (t) => (
      <Badge
        variant="secondary"
        className={
          t.status === 'succeeded' || t.status === 'paid'
            ? 'bg-emerald-100 text-emerald-700 capitalize'
            : t.status === 'failed'
            ? 'bg-rose-100 text-rose-700 capitalize'
            : 'capitalize'
        }
      >
        {t.status || '—'}
      </Badge>
    ),
  },
  {
    key: 'company_id',
    header: 'Company',
    cell: (t) => <span className="text-sm text-muted-foreground">{t.company_id || '—'}</span>,
    className: 'hidden md:table-cell',
  },
  {
    key: 'created_at',
    header: 'Date',
    cell: (t) => <span className="text-sm text-muted-foreground">{fmtDate(t.created_at)}</span>,
    className: 'hidden lg:table-cell',
  },
];

export function TransactionsPage() {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<{ items: Transaction[] }>(api, '/api/platform/purchase-transactions');
  return (
    <div className="space-y-6">
      <PageHeader title="Purchase Transactions" description="All payment transactions processed on the platform." />
      <div className="rounded-xl border bg-card p-4">
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          loading={loading}
          searchable
          searchPlaceholder="Search transactions…"
          searchKeys={['id', 'status', 'company_id']}
          rowKey={(t) => t.id}
          emptyState={<EmptyState icon={<Receipt className="size-6" />} title="No transactions" description="Purchase transactions will appear here." />}
        />
      </div>
    </div>
  );
}
