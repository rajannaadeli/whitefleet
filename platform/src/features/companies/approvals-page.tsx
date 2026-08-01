import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, Clock, Building2 } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { patchCompanyRegistration } from './api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { RegistrationBadge, BillingBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import type { Company } from '@/types';

function formatDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy'); } catch { return '—'; }
}

type Action = { id: string; name: string; status: 'approved' | 'rejected' };

export function CompanyApprovals() {
  const { api } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, loading } = useApiQuery<{ items: Company[] }>(
    api,
    `/api/platform/companies?registration_approval_status=pending_review&take=200&_k=${refreshKey}`,
  );
  const items = data?.items ?? [];

  const handleAction = async () => {
    if (!action) return;
    setSaving(true);
    const result = await patchCompanyRegistration(api, action.id, action.status);
    setSaving(false);
    setAction(null);
    if (result.ok) {
      toast.success(`${action.name} ${action.status === 'approved' ? 'approved' : 'rejected'}`);
      setRefreshKey((k) => k + 1);
    } else {
      toast.error(result.error);
    }
  };

  const columns: Column<Company>[] = [
    {
      key: 'name',
      header: 'Company',
      cell: (c) => (
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Building2 className="size-4" />
          </div>
          <div>
            <p className="font-medium">{c.name}</p>
            <p className="text-xs text-muted-foreground">ABN: {c.abn || '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'suburb',
      header: 'Location',
      cell: (c) => <span className="text-sm text-muted-foreground">{c.suburb || '—'}</span>,
      className: 'hidden md:table-cell',
    },
    {
      key: 'created_at',
      header: 'Registered',
      cell: (c) => <span className="text-sm text-muted-foreground">{formatDate(c.created_at)}</span>,
    },
    {
      key: 'billing',
      header: 'Billing',
      cell: (c) => <BillingBadge status={c.billing_status} />,
      className: 'hidden md:table-cell',
    },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => <RegistrationBadge status={c.registration_approval_status} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (c) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400"
            onClick={() => setAction({ id: c.id, name: c.name, status: 'approved' })}
          >
            <CheckCircle2 className="mr-1 size-3.5" />
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
            onClick={() => setAction({ id: c.id, name: c.name, status: 'rejected' })}
          >
            <XCircle className="mr-1 size-3.5" />
            Reject
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registration Approvals"
        description="Companies awaiting platform approval before they can access their dashboard."
        action={
          <div className="flex items-center gap-2 rounded-lg border bg-amber-50 px-3 py-1.5 text-sm text-amber-700 dark:bg-amber-950/30 dark:text-amber-400">
            <Clock className="size-4" />
            {loading ? '…' : items.length} pending
          </div>
        }
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder="Search companies…"
            searchKeys={['name', 'abn', 'suburb']}
            rowKey={(c) => c.id}
            emptyState={
              <div className="flex flex-col items-center gap-2 py-12">
                <CheckCircle2 className="size-10 text-emerald-500" />
                <p className="font-medium text-muted-foreground">No pending approvals</p>
                <p className="text-sm text-muted-foreground">All registrations have been reviewed.</p>
              </div>
            }
          />
        </div>
      </div>

      <ConfirmDialog
        open={!!action}
        onOpenChange={(o) => { if (!o) setAction(null); }}
        title={action?.status === 'approved' ? `Approve ${action?.name}?` : `Reject ${action?.name}?`}
        description={
          action?.status === 'approved'
            ? 'The company will be approved and gain access to their dashboard.'
            : 'The company registration will be rejected. They will be notified.'
        }
        confirmLabel={action?.status === 'approved' ? 'Approve' : 'Reject'}
        destructive={action?.status === 'rejected'}
        loading={saving}
        onConfirm={handleAction}
      />
    </div>
  );
}
