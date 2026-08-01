import { useMemo, useState } from 'react';
import {
  Package, Plus, Pencil, Trash2, ArrowLeft,
  Users, Download, Tag,
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { DataTable } from '@/components/shared/data-table';
import { FormSheet } from '@/components/shared/form-sheet';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { IconButton } from '@/components/shared/icon-button';
import { useApiQuery, useApiMutation } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { invalidateCache } from '@/lib/api-cache';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import type { InventoryTemplate, InventoryTemplateDetail, InventoryItem } from '@/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

interface CompanyUser { id: string; name: string; email: string; profilePhoto?: string | null; }

function AssigneeCell({ item }: { item: InventoryItem }) {
  const a = item.assignees[0];
  if (!a) return <span className="text-xs text-muted-foreground">Unassigned</span>;
  const initials = a.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="flex items-center gap-1.5">
      <Avatar className="size-6 shrink-0">
        <AvatarImage src={a.profilePhoto ?? undefined} />
        <AvatarFallback className="text-[10px] bg-primary/10 text-primary">{initials}</AvatarFallback>
      </Avatar>
      <span className="text-xs truncate max-w-28">{a.name}</span>
    </div>
  );
}

function RentalCell({ item }: { item: InventoryItem }) {
  if (!item.currentRental) return <span className="text-xs text-muted-foreground">—</span>;
  const { rentalStartAt, rentalEndAt } = item.currentRental;
  return (
    <span className="text-xs text-muted-foreground">
      {rentalStartAt ? format(new Date(rentalStartAt), 'd MMM') : '?'}
      {' → '}
      {rentalEndAt ? format(new Date(rentalEndAt), 'd MMM yy') : 'open'}
    </span>
  );
}

// ─── Template Form ────────────────────────────────────────────────────────────

interface TemplateForm { name: string; details: string; status: string; rentable: boolean; }
const EMPTY_TEMPLATE: TemplateForm = { name: '', details: '', status: 'start', rentable: false };

function TemplateSheet({
  open, onOpenChange, editingId, form, setForm, onSave, saving,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  editingId: string | null; form: TemplateForm; setForm: (f: TemplateForm) => void;
  onSave: () => void; saving: boolean;
}) {
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={editingId ? 'Edit Template' : 'New Inventory Template'} onSave={onSave} saving={saving}>
      <div className="space-y-4">
        <div className="space-y-1.5"><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Two-Way Radio" /></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="start">Active</SelectItem>
                <SelectItem value="pause">Paused</SelectItem>
                <SelectItem value="stop">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col justify-center gap-2 pt-5">
            <div className="flex items-center gap-2">
              <Switch checked={form.rentable} onCheckedChange={(v) => setForm({ ...form, rentable: v })} id="rentable-toggle" />
              <Label htmlFor="rentable-toggle" className="text-sm">Rentable</Label>
            </div>
          </div>
        </div>
        <div className="space-y-1.5"><Label>Description</Label><Textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Describe this equipment type…" rows={3} /></div>
      </div>
    </FormSheet>
  );
}

// ─── Item Form ────────────────────────────────────────────────────────────────

interface ItemForm {
  itemName: string; userId: string; assignmentNotes: string;
  rentStartAt: string; rentEndAt: string;
}
const EMPTY_ITEM: ItemForm = { itemName: '', userId: '', assignmentNotes: '', rentStartAt: '', rentEndAt: '' };

function ItemSheet({
  open, onOpenChange, editingItem, form, setForm, onSave, saving, isRentable, workers,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  editingItem: InventoryItem | null; form: ItemForm; setForm: (f: ItemForm) => void;
  onSave: () => void; saving: boolean; isRentable: boolean; workers: CompanyUser[];
}) {
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={editingItem ? 'Edit Item' : 'Add Item'} onSave={onSave} saving={saving}>
      <div className="space-y-4">
        <div className="space-y-1.5"><Label>Item Name</Label><Input value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} placeholder="e.g. Radio #001" /></div>
        <div className="space-y-1.5">
          <Label>Assign to Worker <span className="text-muted-foreground">(optional)</span></Label>
          <Select value={form.userId} onValueChange={(v) => v !== null && setForm({ ...form, userId: v })}>
            <SelectTrigger><SelectValue placeholder="Select worker…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">Unassigned</SelectItem>
              {workers.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {isRentable && form.userId && (
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label>Rental Start</Label><Input type="date" value={form.rentStartAt} onChange={(e) => setForm({ ...form, rentStartAt: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Rental End <span className="text-muted-foreground">(optional)</span></Label><Input type="date" value={form.rentEndAt} onChange={(e) => setForm({ ...form, rentEndAt: e.target.value })} /></div>
          </div>
        )}
        <div className="space-y-1.5"><Label>Notes</Label><Textarea value={form.assignmentNotes} onChange={(e) => setForm({ ...form, assignmentNotes: e.target.value })} placeholder="Optional notes…" rows={2} /></div>
      </div>
    </FormSheet>
  );
}

// ─── Items Drill-Down View ────────────────────────────────────────────────────

function ItemsView({ template, onBack }: { template: InventoryTemplate; onBack: () => void }) {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const detailKey = `/api/resource-center/inventory/templates/${template.id}`;
  const usersKey = `/api/resource-center/users?companyId=${companyId}`;

  const { data: detail, loading: detailLoading, refetch } = useApiQuery<InventoryTemplateDetail>(api, detailKey);
  const { data: usersData } = useApiQuery<CompanyUser[]>(api, usersKey);
  const workers: CompanyUser[] = Array.isArray(usersData) ? usersData : (usersData as any)?.items ?? [];
  const items: InventoryItem[] = detail?.items ?? [];

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<ItemForm>(EMPTY_ITEM);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);

  const isRentable = detail?.isRentable ?? template.rentable ?? false;

  const { mutate: saveItem, loading: saving } = useApiMutation(
    api,
    editingItem ? 'patch' : 'post',
    editingItem
      ? `/api/resource-center/inventory/items/${editingItem.id}`
      : `/api/resource-center/inventory/${template.id}/items`
  );
  const { mutate: delItem, loading: deleting } = useApiMutation(
    api, 'delete',
    deleteTarget ? `/api/resource-center/inventory/items/${deleteTarget.id}` : ''
  );

  const openCreate = () => { setEditingItem(null); setForm(EMPTY_ITEM); setSheetOpen(true); };
  const openEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      itemName: item.itemName,
      userId: item.assignees[0]?.id ?? '',
      assignmentNotes: '',
      rentStartAt: item.currentRental?.rentalStartAt ? item.currentRental.rentalStartAt.slice(0, 10) : '',
      rentEndAt: item.currentRental?.rentalEndAt ? item.currentRental.rentalEndAt.slice(0, 10) : '',
    });
    setSheetOpen(true);
  };

  const handleSave = async () => {
    const payload: Record<string, unknown> = {
      itemName: form.itemName || template.name,
      userId: form.userId || undefined,
      assignmentNotes: form.assignmentNotes || undefined,
    };
    if (form.rentStartAt) payload.rentStartAt = form.rentStartAt;
    if (form.rentEndAt) payload.rentEndAt = form.rentEndAt;

    await saveItem(payload, {
      successMessage: editingItem ? 'Item updated' : 'Item added',
      onSuccess: () => { invalidateCache(detailKey); refetch(); setSheetOpen(false); },
    });
  };

  const handleDelete = async () => {
    await delItem(undefined, {
      successMessage: 'Item deleted',
      onSuccess: () => { invalidateCache(detailKey); refetch(); setDeleteTarget(null); },
    });
  };

  const assigned = items.filter((i) => i.assignees.length > 0).length;
  const available = items.length - assigned;

  const columns = [
    {
      key: 'itemName', header: 'Item',
      cell: (i: InventoryItem) => <p className="text-sm font-medium">{i.itemName}</p>,
    },
    { key: 'assignee', header: 'Assignee', cell: (i: InventoryItem) => <AssigneeCell item={i} /> },
    ...(isRentable ? [{ key: 'rental', header: 'Rental Period', cell: (i: InventoryItem) => <RentalCell item={i} /> }] : []),
    {
      key: 'status', header: 'Status',
      cell: (i: InventoryItem) => <ResourceStatusBadge status={i.status} />,
    },
    {
      key: 'actions', header: '', className: 'text-right',
      cell: (i: InventoryItem) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton tooltip="Edit / Assign" onClick={() => openEdit(i)}><Pencil className="size-4" /></IconButton>
          <IconButton tooltip="Delete" className="text-destructive" onClick={() => setDeleteTarget(i)}><Trash2 className="size-4" /></IconButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 text-muted-foreground">
          <ArrowLeft className="size-4" /> Inventory
        </Button>
        <span className="text-muted-foreground">/</span>
        <span className="text-sm font-medium">{template.name}</span>
        {isRentable && <Badge variant="outline" className="text-xs text-blue-600 border-blue-200">Rentable</Badge>}
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Items', value: items.length },
          { label: 'Assigned', value: assigned },
          { label: 'Available', value: available },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="text-3xl font-bold tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <Button onClick={openCreate}><Plus className="mr-2 size-4" />Add Item</Button>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3 text-sm text-muted-foreground">
          {detailLoading ? 'Loading…' : `${items.length} item${items.length !== 1 ? 's' : ''}`}
        </div>
        <div className="p-4">
          <DataTable
            columns={columns}
            data={items}
            loading={detailLoading}
            rowKey={(i) => i.id}
            emptyState={<EmptyState icon={<Package className="size-6" />} title="No items yet" description="Add physical units to this inventory template." action={{ label: 'Add Item', onClick: openCreate }} />}
          />
        </div>
      </div>

      <ItemSheet
        open={sheetOpen} onOpenChange={setSheetOpen}
        editingItem={editingItem} form={form} setForm={setForm}
        onSave={handleSave} saving={saving}
        isRentable={isRentable} workers={workers}
      />
      <ConfirmDialog
        open={deleteTarget !== null} onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Item" description={`Delete "${deleteTarget?.itemName}"? This cannot be undone.`}
        confirmLabel="Delete" destructive loading={deleting} onConfirm={handleDelete}
      />
    </div>
  );
}

// ─── Templates List View ──────────────────────────────────────────────────────



export function ProductsPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const cacheKey = `/api/resource-center/inventory?companyId=${companyId}`;

  const { data, loading, refetch } = useApiQuery<InventoryTemplate[]>(api, cacheKey);
  const templates = useMemo<InventoryTemplate[]>(() => Array.isArray(data) ? data : (data as any)?.items ?? [], [data]);

  const [search, setSearch] = useState('');
  const [drilldown, setDrilldown] = useState<InventoryTemplate | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState<TemplateForm>(EMPTY_TEMPLATE);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryTemplate | null>(null);

  const { mutate: save, loading: saving } = useApiMutation(
    api, editingId ? 'patch' : 'post',
    editingId
      ? `/api/resource-center/inventory/${editingId}?companyId=${companyId}`
      : `/api/resource-center/inventory?companyId=${companyId}`
  );
  const { mutate: del, loading: deleting } = useApiMutation(
    api, 'delete',
    deleteTarget ? `/api/resource-center/inventory/${deleteTarget.id}?companyId=${companyId}` : ''
  );

  const filtered = useMemo(() => templates.filter((t) => !search || t.name?.toLowerCase().includes(search.toLowerCase())), [templates, search]);
  const totalItems = useMemo(() => templates.reduce((s, t) => s + (t.itemCount ?? 0), 0), [templates]);

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    await save(
      { name: form.name, details: form.details, status: form.status, isRentable: form.rentable },
      {
        successMessage: editingId ? 'Template updated' : 'Template created',
        onSuccess: () => { invalidateCache(cacheKey); refetch(); setSheetOpen(false); },
      }
    );
  };

  const handleDelete = async () => {
    await del(undefined, {
      successMessage: 'Template deleted',
      onSuccess: () => { invalidateCache(cacheKey); refetch(); setDeleteTarget(null); },
    });
  };

  if (drilldown) return <ItemsView template={drilldown} onBack={() => setDrilldown(null)} />;

  const columns = useMemo(() => [
    {
      key: 'name', header: 'Template',
      cell: (t: InventoryTemplate) => (
        <div className="flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-orange-50">
            <Package className="size-4 text-orange-600" />
          </div>
          <div>
            <p className="font-medium text-sm">{t.name}</p>
            {t.rentable && <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-200 mt-0.5">Rentable</Badge>}
          </div>
        </div>
      ),
    },
    {
      key: 'itemCount', header: 'Items',
      cell: (t: InventoryTemplate) => (
        <span className="text-sm tabular-nums flex items-center gap-1.5">
          <Tag className="size-3.5 text-muted-foreground" />{t.itemCount ?? 0}
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (t: InventoryTemplate) => <ResourceStatusBadge status={t.status} /> },
    {
      key: 'actions', header: '', className: 'text-right',
      cell: (t: InventoryTemplate) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="sm" className="text-xs h-7 px-2.5" onClick={() => setDrilldown(t)}>
            Manage Items
          </Button>
          <IconButton tooltip="Edit" onClick={() => {
            setEditingId(t.id);
            setForm({ name: t.name, details: t.details ?? '', status: t.status ?? 'start', rentable: t.rentable ?? false });
            setSheetOpen(true);
          }}><Pencil className="size-4" /></IconButton>
          <IconButton tooltip="Delete" className="text-destructive" onClick={() => setDeleteTarget(t)}>
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      ),
    },
  ], []);

  return (
    <div className="space-y-6">
      <PageHeader title="Inventory" description="Equipment, tools, and assets managed by your company" />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {[
          { label: 'Item Types', value: templates.length, icon: <Package className="size-4 text-orange-600" /> },
          { label: 'Total Items', value: totalItems, icon: <Tag className="size-4 text-primary" /> },
          { label: 'Rentable Types', value: templates.filter((t) => t.rentable).length, icon: <Users className="size-4 text-emerald-600" /> },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-4 flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-lg bg-muted">{s.icon}</div>
            <div><p className="text-xs text-muted-foreground">{s.label}</p><p className="text-2xl font-bold tabular-nums">{s.value}</p></div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Input placeholder="Search inventory…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Download className="mr-2 size-4" />Import Template
          </Button>
          <Button onClick={() => { setEditingId(null); setForm(EMPTY_TEMPLATE); setSheetOpen(true); }}>
            <Plus className="mr-2 size-4" />New Template
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <div className="border-b px-4 py-3 text-sm text-muted-foreground">
          {loading ? 'Loading…' : `${filtered.length} template${filtered.length !== 1 ? 's' : ''}`}
        </div>
        <div className="p-4">
          <DataTable
            columns={columns} data={filtered} loading={loading} rowKey={(t) => t.id}
            emptyState={<EmptyState icon={<Package className="size-6" />} title="No inventory templates" description="Create a template to start tracking your equipment." action={{ label: 'New Template', onClick: () => { setEditingId(null); setForm(EMPTY_TEMPLATE); setSheetOpen(true); } }} />}
          />
        </div>
      </div>

      <TemplateSheet open={sheetOpen} onOpenChange={setSheetOpen} editingId={editingId} form={form} setForm={setForm} onSave={handleSave} saving={saving} />
      <ImportInventoryTemplateSheet open={importOpen} onOpenChange={setImportOpen} onImported={() => { invalidateCache(cacheKey); refetch(); }} existingTemplates={templates} />
      <ConfirmDialog
        open={deleteTarget !== null} onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Template" description={`Delete "${deleteTarget?.name}" and all its items? This cannot be undone.`}
        confirmLabel="Delete" destructive loading={deleting} onConfirm={handleDelete}
      />
    </div>
  );
}

// ─── Import Template Sheet ──────────────────────────────────────────────────

function ImportInventoryTemplateSheet({
  open, onOpenChange, onImported, existingTemplates,
}: {
  open: boolean; onOpenChange: (v: boolean) => void;
  onImported: () => void; existingTemplates: InventoryTemplate[];
}) {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<InventoryTemplate[]>(
    api, open ? '/api/resource-center/inventory/templates/global' : null
  );
  const globalTemplates = Array.isArray(data) ? data : [];
  const [importingId, setImportingId] = useState<string | null>(null);

  const existingNames = new Set(existingTemplates.map((t) => t.name.toLowerCase()));

  const handleImport = async (t: InventoryTemplate) => {
    setImportingId(t.id);
    const res = await api.post('/api/resource-center/fork/inventory-template', { sourceGlobalId: t.id });
    setImportingId(null);
    if (res.ok) {
      toast.success(`${t.name} imported successfully`);
      onImported();
    } else {
      toast.error((res as any).error ?? 'Failed to import template');
    }
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Import WF Global Template"
      description="Select an inventory template from the WhiteFleet global library to add to your company."
      onSave={() => onOpenChange(false)}
      saving={false}
      saveLabel="Done"
    >
      <div className="space-y-3">
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
        ) : globalTemplates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Package className="size-8 text-muted-foreground mb-3" />
            <p className="font-medium text-sm">No global templates found</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-2">
            {globalTemplates.map((t) => {
              const exists = existingNames.has(t.name.toLowerCase());
              return (
                <div key={t.id} className={`flex items-center justify-between rounded-lg border p-3 ${exists ? 'bg-muted/30 opacity-70' : 'hover:border-primary/50'}`}>
                  <div>
                    <p className="font-medium text-sm flex items-center gap-2">
                      {t.name}
                      {t.rentable && <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-200">Rentable</Badge>}
                    </p>
                    {t.details && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{t.details}</p>}
                  </div>
                  <Button
                    size="sm"
                    variant={exists ? 'secondary' : 'default'}
                    disabled={exists || importingId === t.id}
                    onClick={() => handleImport(t)}
                  >
                    {importingId === t.id ? '⏳' : exists ? 'Imported' : 'Import'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </FormSheet>
  );
}
