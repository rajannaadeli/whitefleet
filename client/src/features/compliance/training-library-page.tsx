import { useState } from 'react';
import { GraduationCap, Plus, Globe, Pencil, Trash2, Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormSheet } from '@/components/shared/form-sheet';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useDebounce } from '@/hooks/use-debounce';
import { invalidateCache } from '@/lib/api-cache';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import type { LibraryItem } from '@/types';

const KIND = 'training';

interface WfTemplate { id: string; name: string; details?: string | null; status?: string | null; }

function WfTemplatePicker({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: (t: WfTemplate[]) => void; }) {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const { data, loading } = useApiQuery<WfTemplate[]>(api, open ? `/api/content-libraries/templates/${KIND}?companyId=${companyId}` : null);
  const templates = Array.isArray(data) ? data : [];
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setSelected((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }

  function handleImport() {
    onImport(templates.filter((t) => selected.has(t.id)));
    setSelected(new Set());
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Import Training from WhiteFleet</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground mb-3">Select training items to import into your company library.</p>
        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : templates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No global templates available.</p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {templates.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted/50 transition-colors">
                <Checkbox checked={selected.has(t.id)} onCheckedChange={() => toggle(t.id)} />
                <div>
                  <p className="text-sm font-medium">{t.name}</p>
                  {t.details && <p className="text-xs text-muted-foreground line-clamp-1">{t.details}</p>}
                </div>
              </label>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleImport} disabled={selected.size === 0}>Import {selected.size > 0 ? `(${selected.size})` : ''}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface FormVals { name: string; details: string; status: 'start' | 'pause' | 'stop'; }
const EMPTY: FormVals = { name: '', details: '', status: 'start' };

export function TrainingLibraryPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [search, setSearch] = useState('');
  const q = useDebounce(search, 300);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryItem | null>(null);
  const [formVals, setFormVals] = useState<FormVals>(EMPTY);
  const [deleteTarget, setDeleteTarget] = useState<LibraryItem | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const cacheKey = `/api/content-libraries/${KIND}?companyId=${companyId}`;
  const { data, loading, refetch } = useApiQuery<LibraryItem[]>(api, cacheKey);
  const items: LibraryItem[] = Array.isArray(data) ? data : [];
  const filtered = items.filter((i) => !q || i.name?.toLowerCase().includes(q.toLowerCase()));

  const { mutate: save, loading: saving } = useApiMutation<LibraryItem>(
    api,
    editing ? 'patch' : 'post',
    editing ? `/api/content-libraries/${KIND}/${editing.id}` : `/api/content-libraries/${KIND}`,
  );
  const { mutate: del, loading: deleting } = useApiMutation<unknown>(
    api, 'delete', deleteTarget ? `/api/content-libraries/${KIND}/${deleteTarget.id}` : `/api/content-libraries/${KIND}`,
  );

  function openCreate() { setEditing(null); setFormVals(EMPTY); setSheetOpen(true); }
  function openEdit(item: LibraryItem) {
    setEditing(item);
    setFormVals({ name: item.name ?? '', details: item.details ?? '', status: (item.status as FormVals['status']) ?? 'start' });
    setSheetOpen(true);
  }

  async function handleSave() {
    if (!formVals.name.trim()) { toast.error('Name is required'); return; }
    await save(
      { sourceType: 'custom', name: formVals.name, details: formVals.details, status: formVals.status, companyId } as any,
      { successMessage: editing ? 'Training updated' : 'Training created', onSuccess: () => { invalidateCache(cacheKey); refetch(); setSheetOpen(false); } },
    );
  }

  async function handleImport(templates: WfTemplate[]) {
    for (const t of templates) {
      await api.post(`/api/content-libraries/${KIND}`, { sourceType: 'whitefleet', template: { id: t.id }, companyId });
    }
    invalidateCache(cacheKey);
    refetch();
    toast.success(`Imported ${templates.length} training item${templates.length > 1 ? 's' : ''}`);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await del(undefined, {
      successMessage: 'Training deleted',
      onSuccess: () => { invalidateCache(cacheKey); refetch(); setDeleteTarget(null); },
    });
  }

  const columns = [
    {
      key: 'name', header: 'Name',
      cell: (item: LibraryItem) => (
        <div>
          <p className="font-medium">{item.name}</p>
          {item.details && <p className="text-xs text-muted-foreground line-clamp-1">{item.details}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', cell: (item: LibraryItem) => <ResourceStatusBadge status={item.status} /> },
    {
      key: 'actions', header: '',
      cell: (item: LibraryItem) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" className="size-8" onClick={() => openEdit(item)}><Pencil className="size-3.5" /></Button>
          <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(item)}><Trash2 className="size-3.5" /></Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Training Library"
        description="Define training requirements workers must complete"
        action={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}><Globe className="mr-1.5 size-4" />Import from WhiteFleet</Button>
            <Button size="sm" onClick={openCreate}><Plus className="mr-1.5 size-4" />Add Training</Button>
          </div>
        }
      />

      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search training…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        rowKey={(item) => item.id}
        loading={loading}
        emptyState={
          <EmptyState
            icon={<GraduationCap className="size-6" />}
            title="No training items yet"
            description="Define training requirements for your workers."
            action={{ label: 'Add Training', onClick: openCreate }}
          />
        }
      />

      <FormSheet open={sheetOpen} onOpenChange={setSheetOpen} title={editing ? 'Edit Training' : 'Add Training'} description={editing ? 'Update training details' : 'Create a new training requirement'} onSave={handleSave} saving={saving}>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Name <span className="text-destructive">*</span></Label>
            <Input value={formVals.name} onChange={(e) => setFormVals((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Safety Induction" />
          </div>
          <div className="space-y-1.5">
            <Label>Details</Label>
            <Textarea value={formVals.details} onChange={(e) => setFormVals((p) => ({ ...p, details: e.target.value }))} rows={3} placeholder="Describe what this training involves…" />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={formVals.status} onValueChange={(v) => setFormVals((p) => ({ ...p, status: v as FormVals['status'] }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="start">Active</SelectItem>
                <SelectItem value="pause">Paused</SelectItem>
                <SelectItem value="stop">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </FormSheet>

      <WfTemplatePicker open={pickerOpen} onClose={() => setPickerOpen(false)} onImport={handleImport} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete training item"
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
