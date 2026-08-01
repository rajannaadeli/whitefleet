import { useMemo, useState } from 'react';
import { Building2, RefreshCw, MapPin, Users, TrendingUp, Eye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { deleteCompany } from './api';
import { ROUTES, BILLING_LABELS } from '@/lib/constants';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { StatCard } from '@/components/shared/stat-card';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { BillingBadge, RegistrationBadge } from '@/components/shared/status-badge';
import { ButtonLink, IconButton } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Company } from '@/types';

function formatDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy'); } catch { return '—'; }
}

export function CompaniesList() {
  const { api } = useAuth();
  const { role } = usePlatformSession();
  const [billingFilter, setBillingFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const path = useMemo(() => {
    const q = new URLSearchParams({ take: '500', skip: '0' });
    if (billingFilter) q.set('billing_status', billingFilter);
    if (!billingFilter) q.set('exclude_pending_registration', '1');
    return `/api/platform/companies?${q}&_k=${refreshKey}`;
  }, [billingFilter, refreshKey]);

  const { data, loading } = useApiQuery<{ items: Company[]; total: number }>(api, path);
  const items = useMemo(() => data?.items ?? [], [data]);

  const stats = useMemo(() => ({
    total: data?.total ?? items.length,
    active: items.filter((c) => c.billing_status === 'active').length,
    inactive: items.filter((c) => c.billing_status !== 'active').length,
    locations: new Set(items.map((c) => c.suburb).filter(Boolean)).size,
  }), [data, items]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await deleteCompany(api, deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (result.ok) {
      toast.success(`${deleteTarget.name} deleted`);
      setRefreshKey((k) => k + 1);
    } else {
      toast.error((result as { ok: false; error: string }).error);
    }
  };

  const columns: Column<Company>[] = [
    {
      key: 'name',
      header: 'Company',
      cell: (c) => (
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Building2 className="size-4" />
          </div>
          <div className="min-w-0">
            <ButtonLink
              to={ROUTES.companyDetail(c.id)}
              variant="link"
              className="h-auto p-0 truncate font-medium"
            >
              {c.name}
            </ButtonLink>
            <p className="truncate text-xs text-muted-foreground">{c.suburb ?? '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'abn',
      header: 'ABN',
      cell: (c) => <span className="font-mono text-sm text-muted-foreground">{c.abn || '—'}</span>,
      className: 'hidden md:table-cell',
    },
    {
      key: 'plan',
      header: 'Plan',
      cell: (c) => <span className="text-sm">{c.plan_tier ?? '—'}</span>,
      className: 'hidden lg:table-cell',
    },
    {
      key: 'created_at',
      header: 'Created',
      cell: (c) => <span className="text-sm text-muted-foreground">{formatDate(c.created_at)}</span>,
      className: 'hidden lg:table-cell',
    },
    {
      key: 'registration',
      header: 'Registration',
      cell: (c) => <RegistrationBadge status={c.registration_approval_status} />,
    },
    {
      key: 'billing',
      header: 'Billing',
      cell: (c) => <BillingBadge status={c.billing_status} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (c) => (
        <div className="flex justify-end gap-1">
          <ButtonLink to={ROUTES.companyDetail(c.id)} variant="ghost" size="icon" className="size-8" tooltip="View details">
            <Eye className="size-4" />
          </ButtonLink>
          {role === 'super_admin' && (
            <IconButton
              tooltip="Delete company"
              className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setDeleteTarget({ id: c.id, name: c.name })}
            >
              <Trash2 className="size-4" />
            </IconButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        description="All onboarded tenant companies. New registrations appear under Approvals."
        action={
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((k) => k + 1)}>
            <RefreshCw className="mr-2 size-4" />
            Refresh
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total Companies" value={stats.total} icon={<Building2 className="size-5" />} loading={loading} trend={{ label: '+19%', positive: true }} />
        <StatCard title="Active" value={stats.active} icon={<TrendingUp className="size-5" />} loading={loading} trend={{ label: '+6%', positive: true }} />
        <StatCard title="Inactive" value={stats.inactive} icon={<Users className="size-5" />} loading={loading} trend={{ label: '-12%', positive: false }} />
        <StatCard title="Locations" value={stats.locations} icon={<MapPin className="size-5" />} loading={loading} />
      </div>

      {/* Filters + Table */}
      <div className="rounded-xl border bg-card">
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <Select value={billingFilter} onValueChange={(v) => setBillingFilter(v ?? '')}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All billing" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All (approved)</SelectItem>
              {Object.entries(BILLING_LABELS).map(([k, label]) => (
                <SelectItem key={k} value={k}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="ml-auto text-sm text-muted-foreground">
            {loading ? 'Loading…' : `${items.length} companies`}
          </span>
        </div>
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder="Search by name, ABN, suburb…"
            searchKeys={['name', 'abn', 'suburb']}
            rowKey={(c) => c.id}
          />
        </div>
      </div>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title={`Delete ${deleteTarget?.name ?? 'company'}?`}
        description="This will permanently delete the company and all its data. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
