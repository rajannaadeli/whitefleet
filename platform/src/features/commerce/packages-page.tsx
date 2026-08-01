import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { Package } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Box } from 'lucide-react';

const columns: Column<Package>[] = [
  { key: 'name', header: 'Package', cell: (p) => <span className="font-medium">{p.name}</span> },
  { key: 'tier', header: 'Tier', cell: (p) => <Badge variant="secondary" className="capitalize">{p.tier || '—'}</Badge>, className: 'hidden md:table-cell' },
  {
    key: 'price',
    header: 'Price',
    cell: (p) => (
      <span className="text-sm font-mono">
        {p.price != null ? `${p.currency ?? 'AUD'} ${Number(p.price).toFixed(2)}` : '—'}
      </span>
    ),
    className: 'hidden md:table-cell',
  },
];

export function PackagesPage() {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<{ items: Package[] }>(api, '/api/platform/packages');
  return (
    <div className="space-y-6">
      <PageHeader title="Packages" description="Available subscription packages and pricing tiers on the platform." />
      <div className="rounded-xl border bg-card p-4">
        <DataTable
          columns={columns}
          data={data?.items ?? []}
          loading={loading}
          searchable
          searchPlaceholder="Search packages…"
          searchKeys={['name', 'tier']}
          rowKey={(p) => p.id}
          emptyState={<EmptyState icon={<Box className="size-6" />} title="No packages" description="Subscription packages will appear here." />}
        />
      </div>
    </div>
  );
}
