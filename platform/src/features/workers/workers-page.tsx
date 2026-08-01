import { useState } from 'react';
import { toast } from 'sonner';
import { Users, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSheet } from '@/components/shared/form-sheet';

interface WorkerRow {
  id: string;
  user_id: string;
  headline: string | null;
  visible_to_employers: boolean;
  user: {
    id: string;
    email: string;
    first_name: string | null;
    last_name: string | null;
  } | null;
}

function AddWorkerSheet({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const { api } = useAuth();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '' });

  const handleSave = async () => {
    if (!form.firstName || !form.lastName || !form.email) {
      toast.error('All fields are required');
      return;
    }
    setSaving(true);
    const result = await api.post('/api/platform/workers/pool', form);
    setSaving(false);
    
    if (result.ok) {
      toast.success('Worker created and added to pool');
      onSuccess();
      onOpenChange(false);
      setForm({ firstName: '', lastName: '', email: '' });
    } else {
      toast.error((result as { error: string }).error ?? 'Failed to add worker');
    }
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add Worker"
      description="Create a new worker profile. They will receive an email to set their password."
      onSave={handleSave}
      saving={saving}
      saveLabel="Create Worker"
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>First Name</Label>
          <Input value={form.firstName} onChange={(e) => setForm(f => ({ ...f, firstName: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label>Last Name</Label>
          <Input value={form.lastName} onChange={(e) => setForm(f => ({ ...f, lastName: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input type="email" value={form.email} onChange={(e) => setForm(f => ({ ...f, email: e.target.value }))} />
        </div>
      </div>
    </FormSheet>
  );
}

export function WorkersPage() {
  const { api } = useAuth();
  const { role } = usePlatformSession();
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [addSheetOpen, setAddSheetOpen] = useState(false);

  const { data, loading } = useApiQuery<{ items: WorkerRow[]; total: number }>(
    api,
    `/api/platform/workers/pool?_k=${refreshKey}`,
  );
  const items = data?.items ?? [];

  const toggleVisibility = async (userId: string, next: boolean) => {
    setBusyId(userId);
    const result = await api.patch(`/api/platform/workers/${userId}/visibility`, { visible_to_employers: next });
    setBusyId(null);
    if (result.ok) {
      toast.success(next ? 'Worker set as visible' : 'Worker hidden from employers');
      setRefreshKey((k) => k + 1);
    } else {
      toast.error((result as { error: string }).error ?? 'Failed to update');
    }
  };

  const columns: Column<WorkerRow>[] = [
    {
      key: 'user',
      header: 'Worker',
      cell: (w) => (
        <div>
          <p className="font-medium">
            {[w.user?.first_name, w.user?.last_name].filter(Boolean).join(' ') || '—'}
          </p>
          <p className="text-xs text-muted-foreground">{w.user?.email ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'headline',
      header: 'Headline',
      cell: (w) => <span className="text-sm text-muted-foreground">{w.headline || '—'}</span>,
      className: 'hidden md:table-cell',
    },
    {
      key: 'visibility',
      header: 'Visible to Employers',
      cell: (w) => (
        <Badge
          variant="secondary"
          className={
            w.visible_to_employers
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
              : 'bg-muted text-muted-foreground'
          }
        >
          {w.visible_to_employers ? 'Visible' : 'Hidden'}
        </Badge>
      ),
    },
    ...(role === 'super_admin'
      ? [{
          key: 'actions',
          header: '',
          className: 'text-right',
          cell: (w: WorkerRow) => (
            <Button
              variant="outline"
              size="sm"
              disabled={busyId === String(w.user_id)}
              onClick={() => toggleVisibility(String(w.user_id), !w.visible_to_employers)}
            >
              {w.visible_to_employers
                ? <><EyeOff className="mr-1 size-3.5" />Hide</>
                : <><Eye className="mr-1 size-3.5" />Show</>}
            </Button>
          ),
        }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <PageHeader
          title="Worker Pool"
          description="Users who opted in to be visible to subscribing employers."
        />
        {role === 'super_admin' && (
          <Button onClick={() => setAddSheetOpen(true)}>Add Worker</Button>
        )}
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm text-muted-foreground">
            {loading ? 'Loading…' : `${data?.total ?? 0} workers in pool`}
          </span>
        </div>
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            searchable
            searchPlaceholder="Search workers…"
            searchKeys={['headline'] as (keyof WorkerRow)[]}
            rowKey={(w) => w.id}
            emptyState={
              <EmptyState
                icon={<Users className="size-6" />}
                title="No workers in the pool"
                description="Workers who opt-in to visibility will appear here."
              />
            }
          />
        </div>
      </div>
      
      <AddWorkerSheet
        open={addSheetOpen}
        onOpenChange={setAddSheetOpen}
        onSuccess={() => setRefreshKey(k => k + 1)}
      />
    </div>
  );
}
