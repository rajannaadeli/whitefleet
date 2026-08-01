import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { Domain } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Globe } from 'lucide-react';
import { format } from 'date-fns';

function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy'); } catch { return '—'; }
}

const columns: Column<Domain>[] = [
  { key: 'domain', header: 'Domain', cell: (d) => <span className="font-medium font-mono">{d.domain}</span> },
  { key: 'company_id', header: 'Company', cell: (d) => <span className="text-sm text-muted-foreground">{d.company_id || '—'}</span>, className: 'hidden md:table-cell' },
  {
    key: 'status',
    header: 'Status',
    cell: (d) => (
      <Badge variant="secondary" className={d.status === 'active' ? 'bg-emerald-100 text-emerald-700 capitalize' : 'capitalize'}>
        {d.status || '—'}
      </Badge>
    ),
  },
  { key: 'created_at', header: 'Added', cell: (d) => <span className="text-sm text-muted-foreground">{fmtDate(d.created_at)}</span>, className: 'hidden lg:table-cell' },
];

export function DomainsPage() {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<{ items: Domain[] }>(api, '/api/platform/domains');
  return (
    <div className="space-y-6">
      <PageHeader title="Domains" description="Custom domains registered by company tenants." />
      <div className="rounded-xl border bg-card p-4">
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          loading={loading}
          searchable
          searchPlaceholder="Search domains…"
          searchKeys={['domain', 'status']}
          rowKey={(d) => d.id}
          emptyState={<EmptyState icon={<Globe className="size-6" />} title="No domains" description="Custom company domains will appear here." />}
        />
      </div>
    </div>
  );
}
