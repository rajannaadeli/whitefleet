import { useState } from 'react';
import { Activity, Filter } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import type { AuditEntry } from '../library/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatWhen(iso: string | null | undefined) {
  if (!iso) return '—';
  try { return format(new Date(iso), 'dd MMM yyyy, HH:mm:ss'); } catch { return '—'; }
}

function actionVariant(action: string): string {
  const a = String(action).toLowerCase();
  if (a.includes('delete') || a.includes('remove')) return 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400';
  if (a.includes('create') || a.includes('add') || a.includes('approve')) return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
  if (a.includes('update') || a.includes('patch') || a.includes('edit')) return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

export function AuditPage() {
  const { api } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);

  const { data, loading, error } = useApiQuery<{ items: AuditEntry[]; total: number }>(
    api,
    `/api/platform/audit?take=200&_k=${refreshKey}`,
  );
  const items = data?.items ?? [];

  const columns: Column<AuditEntry>[] = [
    {
      key: 'created_at',
      header: 'When',
      cell: (e) => <span className="whitespace-nowrap text-sm text-muted-foreground font-mono">{formatWhen(e.created_at)}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      cell: (e) => (
        <Badge variant="secondary" className={`font-mono text-xs ${actionVariant(e.action)}`}>
          {e.action}
        </Badge>
      ),
    },
    {
      key: 'resource_type',
      header: 'Resource',
      cell: (e) => (
        <div className="text-sm">
          <span className="font-medium">{e.resource_type || '—'}</span>
          {e.resource_id && (
            <p className="font-mono text-xs text-muted-foreground truncate max-w-[180px]">{e.resource_id}</p>
          )}
        </div>
      ),
      className: 'hidden md:table-cell',
    },
    {
      key: 'actor',
      header: 'Actor',
      cell: (e) => (
        <span className="text-sm text-muted-foreground">
          {e.actor?.email || e.actor_user_id || '—'}
        </span>
      ),
      className: 'hidden lg:table-cell',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        description="Super admin–only log of all platform actions."
        action={
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((k) => k + 1)}>
            <Filter className="mr-2 size-4" />Refresh
          </Button>
        }
      />

      {error === 'Super admin only' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-400">
          <Activity className="mx-auto mb-2 size-8" />
          <p className="font-medium">Super admin access required</p>
          <p className="text-sm">Only super admins can view the audit log.</p>
        </div>
      )}

      {error !== 'Super admin only' && (
        <div className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <span className="text-sm text-muted-foreground">
              {loading ? 'Loading…' : `${data?.total ?? 0} entries`}
            </span>
          </div>
          <div className="p-4">
            <DataTable
              columns={columns}
              data={items}
              loading={loading}
              searchable
              searchPlaceholder="Filter by action, resource, or actor…"
              searchKeys={['action', 'resource_type', 'resource_id']}
              rowKey={(e) => e.id}
              emptyState={
                <EmptyState
                  icon={<Activity className="size-6" />}
                  title="No audit entries"
                  description="Platform actions will be logged here."
                />
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
