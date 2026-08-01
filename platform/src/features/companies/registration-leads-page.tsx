import { format } from 'date-fns';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import type { RegistrationLead } from '@/types';

function formatDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy, HH:mm'); } catch { return '—'; }
}

export function RegistrationLeads() {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<{ items: RegistrationLead[] }>(
    api,
    '/api/platform/registration-leads?take=200',
  );
  const items = data?.items ?? [];

  const columns: Column<RegistrationLead>[] = [
    {
      key: 'company_name',
      header: 'Company Name',
      cell: (r) => <span className="font-medium">{r.company_name}</span>,
    },
    {
      key: 'email',
      header: 'Contact Email',
      cell: (r) => <span className="text-sm text-muted-foreground">{r.email}</span>,
    },
    {
      key: 'created_at',
      header: 'Submitted',
      cell: (r) => <span className="text-sm text-muted-foreground">{formatDate(r.created_at)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registration Leads"
        description="Companies that have started but not yet completed registration."
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder="Search by name or email…"
            searchKeys={['company_name', 'email']}
            rowKey={(r) => r.id}
            emptyState={
              <EmptyState
                icon={<UserPlus className="size-6" />}
                title="No registration leads"
                description="No companies are in the lead stage right now."
              />
            }
          />
        </div>
      </div>
    </div>
  );
}
