import { useState } from 'react';
import { Plus, FileText, Eye, Pencil, Trash2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { useAuth } from '@/hooks/use-auth';
import { useApiQuery } from '@/hooks/use-api';
import { useDebounce } from '@/hooks/use-debounce';
import { usePlatformSession } from '@/hooks/use-platform-session';
import { createDocument, deleteDocument } from '../companies/api';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ButtonLink } from '@/components/shared/button-link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FormSheet, IconButton } from '@/components/shared';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ROUTES } from '@/lib/constants';
import type { PlatformDocument } from '@/types';

function formatDate(d: string | null | undefined) {
  if (!d) return '—';
  try { return format(new Date(d), 'dd MMM yyyy'); } catch { return '—'; }
}

const DOC_TYPES = ['compliance', 'induction', 'policy', 'training', 'contract', 'other'];

export function DocumentsList() {
  const { api } = useAuth();
  const { role } = usePlatformSession();
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [deleteTarget, setDeleteTarget] = useState<PlatformDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', type: 'compliance', expiry_required: false });

  const { data: docs, loading } = useApiQuery<{ items: PlatformDocument[] } | PlatformDocument[]>(
    api,
    `/api/platform/documents?search=${encodeURIComponent(debouncedSearch.trim())}&_k=${refreshKey}`,
  );
  // API may return { items: [] } or a bare array depending on backend version
  const items: PlatformDocument[] = Array.isArray(docs)
    ? docs
    : (docs as { items?: PlatformDocument[] })?.items ?? [];

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await deleteDocument(api, deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (result.ok) { toast.success('Document deleted'); setRefreshKey((k) => k + 1); }
    else { toast.error((result as { error: string }).error); }
  };

  const handleCreate = async () => {
    if (!draft.name.trim()) { toast.error('Name is required'); return; }
    setCreating(true);
    const result = await createDocument(api, { name: draft.name, type: draft.type, expiry_required: draft.expiry_required });
    setCreating(false);
    if (result.ok) {
      toast.success('Document created');
      setShowCreate(false);
      setDraft({ name: '', type: 'compliance', expiry_required: false });
      setRefreshKey((k) => k + 1);
    } else {
      toast.error((result as { error: string }).error);
    }
  };

  const columns: Column<PlatformDocument>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (d) => (
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileText className="size-4" />
          </div>
          <span className="font-medium">{d.name}</span>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      cell: (d) => <Badge variant="secondary" className="capitalize">{d.type || '—'}</Badge>,
    },
    {
      key: 'expiry_required',
      header: 'Expiry required',
      cell: (d) => (
        <Badge variant="secondary" className={d.expiry_required ? 'bg-amber-100 text-amber-700' : ''}>
          {d.expiry_required ? 'Yes' : 'No'}
        </Badge>
      ),
      className: 'hidden md:table-cell',
    },
    {
      key: 'updated_at',
      header: 'Last updated',
      cell: (d) => <span className="text-sm text-muted-foreground">{formatDate(d.updated_at ?? d.created_at)}</span>,
      className: 'hidden lg:table-cell',
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (d) => (
        <div className="flex justify-end gap-1">
          <ButtonLink to={ROUTES.documentDetail(d.id)} variant="ghost" size="icon" className="size-8" tooltip="View details">
            <Eye className="size-4" />
          </ButtonLink>
          {role === 'super_admin' && (
            <>
              <ButtonLink to={ROUTES.documentDetail(d.id)} variant="ghost" size="icon" className="size-8" tooltip="Edit document">
                <Pencil className="size-4" />
              </ButtonLink>
              <IconButton
                tooltip="Delete document"
                className="size-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteTarget(d)}
              >
                <Trash2 className="size-4" />
              </IconButton>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Platform-wide compliance and induction document templates."
        action={
          role === 'super_admin' ? (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus className="mr-2 size-4" />New document
            </Button>
          ) : undefined
        }
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search documents…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            rowKey={(d) => d.id}
            emptyState={
              <EmptyState
                icon={<FileText className="size-6" />}
                title="No documents yet"
                description="Create platform document templates to assign to companies."
                action={role === 'super_admin' ? { label: 'Create document', onClick: () => setShowCreate(true) } : undefined}
              />
            }
          />
        </div>
      </div>

      {/* Create form sheet */}
      <FormSheet
        open={showCreate}
        onOpenChange={setShowCreate}
        title="New Document"
        onSave={handleCreate}
        saving={creating}
        saveLabel="Create document"
      >
        <div className="space-y-4 px-6">
          <div className="space-y-1.5">
            <Label>Name <span className="text-destructive">*</span></Label>
            <Input placeholder="e.g. Working at Heights" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={draft.type} onValueChange={(v) => setDraft({ ...draft, type: v ?? 'compliance' })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DOC_TYPES.map((t) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label>Expiry required</Label>
            <Switch checked={draft.expiry_required} onCheckedChange={(v) => setDraft({ ...draft, expiry_required: v })} />
          </div>
        </div>
      </FormSheet>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This document will be removed from the platform. Companies linked to it will lose access."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
