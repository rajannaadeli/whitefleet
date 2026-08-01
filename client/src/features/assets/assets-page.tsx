import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Plus, Pencil, Trash2, ArrowLeft, Download, Package, Boxes, Truck, UserCheck, Search,
  ChevronUp, ChevronDown, ChevronsUpDown, Hash, ExternalLink,
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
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
import {
  useReactTable, getCoreRowModel, getFilteredRowModel, getSortedRowModel, getPaginationRowModel,
  flexRender, type ColumnDef, type SortingState,
} from '@tanstack/react-table';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmployeeSelect, type EmployeeOption } from '@/components/shared/employee-select';
import { ASSET_CATEGORIES, getAssetCategory } from '@/lib/asset-categories';
import { ROUTES } from '@/lib/constants';
import type { InventoryTemplate, InventoryTemplateDetail, InventoryItem } from '@/types';

// ─── Shared bits ──────────────────────────────────────────────────────────────

function assigneeToOption(a: InventoryItem['assignees'][number] | undefined): EmployeeOption | null {
  if (!a) return null;
  const parts = a.name.trim().split(' ');
  return { id: a.id, first_name: parts[0] ?? null, last_name: parts.slice(1).join(' ') || null, email: a.email ?? null, user_details: { profile_photo: a.profilePhoto ?? null } };
}

function SortIcon({ dir }: { dir: 'asc' | 'desc' | false }) {
  if (dir === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (dir === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}
function SortHead({ label, onClick, dir }: { label: string; onClick: () => void; dir: 'asc' | 'desc' | false }) {
  return <button className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors" onClick={onClick}>{label}<SortIcon dir={dir} /></button>;
}

function CategoryTile({ category, className }: { category: string | null | undefined; className?: string }) {
  const meta = getAssetCategory(category);
  const Icon = meta.icon;
  return <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg border ${meta.tone} ${className ?? ''}`}><Icon className="size-4" /></div>;
}
function CategoryBadge({ category }: { category: string | null | undefined }) {
  const meta = getAssetCategory(category);
  return <Badge variant="outline" className={`text-[10px] ${meta.tone}`}>{meta.label}</Badge>;
}

function AssigneeCell({ item }: { item: InventoryItem }) {
  const a = item.assignees[0];
  if (!a) return <span className="text-xs text-muted-foreground">Unassigned</span>;
  const initials = a.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="flex items-center gap-1.5">
      <Avatar className="size-6 shrink-0"><AvatarImage src={a.profilePhoto ?? undefined} /><AvatarFallback className="text-[10px] bg-primary/10 text-primary">{initials}</AvatarFallback></Avatar>
      <span className="text-xs truncate max-w-28">{a.name}</span>
    </div>
  );
}

function itemSerial(i: InventoryItem): string | null {
  const s = i.formData?.serial;
  return s != null && String(s).trim() ? String(s) : null;
}

// ─── Asset Type Form ──────────────────────────────────────────────────────────

interface TypeForm { name: string; details: string; status: string; rentable: boolean; category: string; }
const EMPTY_TYPE: TypeForm = { name: '', details: '', status: 'start', rentable: false, category: 'vehicle' };

function AssetTypeSheet({ open, onOpenChange, editingId, form, setForm, onSave, saving }: {
  open: boolean; onOpenChange: (v: boolean) => void; editingId: string | null;
  form: TypeForm; setForm: (f: TypeForm) => void; onSave: () => void; saving: boolean;
}) {
  const selectedMeta = getAssetCategory(form.category);
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={editingId ? 'Edit Asset Type' : 'New Asset Type'} onSave={onSave} saving={saving}>
      <div className="space-y-4">
        <div className="space-y-1.5"><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Delivery Van, Two-Way Radio" /></div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Select value={form.category} onValueChange={(v) => v && setForm({ ...form, category: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {ASSET_CATEGORIES.map((c) => { const Icon = c.icon; return <SelectItem key={c.id} value={c.id}><span className="flex items-center gap-2"><Icon className="size-3.5" />{c.label}</span></SelectItem>; })}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{selectedMeta.description}{selectedMeta.locatable ? ' Location can be estimated from the assigned worker.' : ''}</p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={form.status} onValueChange={(v) => v && setForm({ ...form, status: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="start">Active</SelectItem><SelectItem value="pause">Paused</SelectItem><SelectItem value="stop">Inactive</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="flex flex-col justify-center gap-2 pt-5">
            <div className="flex items-center gap-2"><Switch checked={form.rentable} onCheckedChange={(v) => setForm({ ...form, rentable: v })} id="rentable-toggle" /><Label htmlFor="rentable-toggle" className="text-sm">Rentable</Label></div>
          </div>
        </div>
        <div className="space-y-1.5"><Label>Description</Label><Textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="Describe this asset type…" rows={3} /></div>
      </div>
    </FormSheet>
  );
}

// ─── Asset (item) Form ────────────────────────────────────────────────────────

interface AssetForm { itemName: string; serial: string; userId: string; assignmentNotes: string; rentStartAt: string; rentEndAt: string; }
const EMPTY_ASSET: AssetForm = { itemName: '', serial: '', userId: '', assignmentNotes: '', rentStartAt: '', rentEndAt: '' };

function AssetSheet({ open, onOpenChange, editing, form, setForm, onSave, saving, isRentable }: {
  open: boolean; onOpenChange: (v: boolean) => void; editing: InventoryItem | null;
  form: AssetForm; setForm: (f: AssetForm) => void; onSave: () => void; saving: boolean; isRentable: boolean;
}) {
  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title={editing ? 'Edit Asset' : 'Add Asset'} onSave={onSave} saving={saving}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5"><Label>Asset Name</Label><Input value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} placeholder="e.g. Delivery Van" /></div>
          <div className="space-y-1.5"><Label>Serial / Reg. No. <span className="text-muted-foreground">(optional)</span></Label><Input value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} placeholder="e.g. ABC-123 / SN-0098" /></div>
        </div>
        <div className="space-y-1.5">
          <Label>Assign to Worker <span className="text-muted-foreground">(optional)</span></Label>
          <EmployeeSelect value={form.userId || null} initialEmployee={assigneeToOption(editing?.assignees[0])} onChange={(id) => setForm({ ...form, userId: id ?? '' })} placeholder="Search and select worker…" />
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

// ─── Manage Assets view (driven by URL /assets/:id) ───────────────────────────

function AssetTypeManageView({ typeId }: { typeId: string }) {
  const { api } = useAuth();
  const navigate = useNavigate();
  const detailKey = `/api/resource-center/inventory/templates/${typeId}`;
  const { data: detail, loading, refetch } = useApiQuery<InventoryTemplateDetail>(api, detailKey);
  const items: InventoryItem[] = detail?.items ?? [];
  const isRentable = detail?.isRentable ?? false;
  const category = detail?.category;

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<AssetForm>(EMPTY_ASSET);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [sorting, setSorting] = useState<SortingState>([]);

  const { mutate: saveAsset, loading: saving } = useApiMutation(api, editing ? 'patch' : 'post', editing ? `/api/resource-center/inventory/items/${editing.id}` : `/api/resource-center/inventory/${typeId}/items`);
  const { mutate: delAsset, loading: deleting } = useApiMutation(api, 'delete', deleteTarget ? `/api/resource-center/inventory/items/${deleteTarget.id}` : '');

  const openCreate = () => { setEditing(null); setForm(EMPTY_ASSET); setSheetOpen(true); };
  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setForm({
      itemName: item.itemName, serial: itemSerial(item) ?? '',
      userId: item.assignees[0]?.id ?? '', assignmentNotes: '',
      rentStartAt: item.currentRental?.rentalStartAt ? item.currentRental.rentalStartAt.slice(0, 10) : '',
      rentEndAt: item.currentRental?.rentalEndAt ? item.currentRental.rentalEndAt.slice(0, 10) : '',
    });
    setSheetOpen(true);
  };

  const handleSave = async () => {
    const payload: Record<string, unknown> = {
      itemName: form.itemName || detail?.name || 'Asset',
      userId: form.userId || undefined,
      assignmentNotes: form.assignmentNotes || undefined,
      formData: { serial: form.serial.trim() || undefined },
    };
    if (form.rentStartAt) payload.rentStartAt = form.rentStartAt;
    if (form.rentEndAt) payload.rentEndAt = form.rentEndAt;
    await saveAsset(payload, { successMessage: editing ? 'Asset updated' : 'Asset added', onSuccess: () => { invalidateCache(detailKey); refetch(); setSheetOpen(false); } });
  };
  const handleDelete = async () => {
    await delAsset(undefined, { successMessage: 'Asset deleted', onSuccess: () => { invalidateCache(detailKey); refetch(); setDeleteTarget(null); } });
  };

  const assigned = items.filter((i) => i.assignees.length > 0).length;
  const available = items.length - assigned;

  const columns: ColumnDef<InventoryItem>[] = useMemo(() => [
    { id: 'name', accessorFn: (r) => r.itemName, header: ({ column }) => <SortHead label="Asset" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />, cell: ({ row }) => <p className="text-sm font-medium">{row.original.itemName}</p> },
    { id: 'serial', accessorFn: (r) => itemSerial(r) ?? '', header: 'Serial / Reg.', cell: ({ row }) => { const s = itemSerial(row.original); return s ? <span className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground"><Hash className="size-3" />{s}</span> : <span className="text-xs text-muted-foreground">—</span>; } },
    { id: 'assignee', accessorFn: (r) => r.assignees[0]?.name ?? '', header: ({ column }) => <SortHead label="Assigned to" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />, cell: ({ row }) => <AssigneeCell item={row.original} /> },
    ...(isRentable ? [{ id: 'rental', header: 'Rental', cell: ({ row }: { row: { original: InventoryItem } }) => { const r = row.original.currentRental; return r ? <span className="text-xs text-muted-foreground">{r.rentalStartAt ? format(new Date(r.rentalStartAt), 'd MMM') : '?'} → {r.rentalEndAt ? format(new Date(r.rentalEndAt), 'd MMM yy') : 'open'}</span> : <span className="text-xs text-muted-foreground">—</span>; } } as ColumnDef<InventoryItem>] : []),
    { id: 'status', accessorFn: (r) => r.status, header: 'Status', cell: ({ row }) => <ResourceStatusBadge status={row.original.status} /> },
    { id: 'actions', header: () => null, cell: ({ row }) => <div className="flex items-center justify-end gap-1"><IconButton tooltip="Edit / Assign" onClick={() => openEdit(row.original)}><Pencil className="size-4" /></IconButton><IconButton tooltip="Delete" className="text-destructive" onClick={() => setDeleteTarget(row.original)}><Trash2 className="size-4" /></IconButton></div> },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [isRentable]);

  const table = useReactTable({ data: items, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 25 } } });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate(ROUTES.assets)} className="gap-1.5 text-muted-foreground"><ArrowLeft className="size-4" /> Assets</Button>
        <span className="text-muted-foreground">/</span>
        <CategoryTile category={category} className="size-7" />
        <span className="text-sm font-medium">{detail?.name ?? (loading ? 'Loading…' : 'Asset type')}</span>
        {category && <CategoryBadge category={category} />}
        {isRentable && <Badge variant="outline" className="text-xs text-blue-600 border-blue-200">Rentable</Badge>}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[{ label: 'Total', value: items.length, tone: 'text-foreground' }, { label: 'Assigned', value: assigned, tone: 'text-emerald-600' }, { label: 'Available', value: available, tone: 'text-foreground' }].map(({ label, value, tone }) => (
          <div key={label} className="flex items-baseline gap-1.5"><span className="text-xs text-muted-foreground">{label}</span><span className={`text-sm font-semibold tabular-nums ${tone}`}>{loading ? <Skeleton className="h-4 w-6 inline-block" /> : value}</span></div>
        ))}
        <Button size="sm" onClick={openCreate} className="ml-auto gap-1.5"><Plus className="size-4" />Add Asset</Button>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>{table.getHeaderGroups().map((hg) => <TableRow key={hg.id} className="hover:bg-transparent border-b bg-muted/10">{hg.headers.map((h) => <TableHead key={h.id} className="h-10 px-4">{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</TableHead>)}</TableRow>)}</TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => <TableRow key={i}><TableCell colSpan={columns.length} className="px-4 py-3"><Skeleton className="h-8 w-full" /></TableCell></TableRow>)
              ) : items.length === 0 ? (
                <TableRow><TableCell colSpan={columns.length} className="py-14 text-center"><EmptyState icon={<Package className="size-6" />} title="No assets yet" description="Add individual units of this asset type and assign them to workers." action={{ label: 'Add Asset', onClick: openCreate }} /></TableCell></TableRow>
              ) : (
                table.getRowModel().rows.map((row) => <TableRow key={row.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">{row.getVisibleCells().map((c) => <TableCell key={c.id} className="px-4 py-2.5">{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>)}</TableRow>)
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <AssetSheet open={sheetOpen} onOpenChange={setSheetOpen} editing={editing} form={form} setForm={setForm} onSave={handleSave} saving={saving} isRentable={isRentable} />
      <ConfirmDialog open={deleteTarget !== null} onOpenChange={(v) => !v && setDeleteTarget(null)} title="Delete Asset" description={`Delete "${deleteTarget?.itemName}"? This cannot be undone.`} confirmLabel="Delete" destructive loading={deleting} onConfirm={handleDelete} />
    </div>
  );
}

// ─── Asset Types list ─────────────────────────────────────────────────────────

function AssetTypesList() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const navigate = useNavigate();
  const cacheKey = `/api/resource-center/inventory?companyId=${companyId}`;
  const { data, loading, refetch } = useApiQuery<InventoryTemplate[]>(api, cacheKey);
  const types = useMemo<InventoryTemplate[]>(() => (Array.isArray(data) ? data : (data as any)?.items ?? []), [data]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [form, setForm] = useState<TypeForm>(EMPTY_TYPE);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryTemplate | null>(null);

  const { mutate: save, loading: saving } = useApiMutation(api, editingId ? 'patch' : 'post', editingId ? `/api/resource-center/inventory/${editingId}?companyId=${companyId}` : `/api/resource-center/inventory?companyId=${companyId}`);
  const { mutate: del, loading: deleting } = useApiMutation(api, 'delete', deleteTarget ? `/api/resource-center/inventory/${deleteTarget.id}?companyId=${companyId}` : '');

  const filtered = useMemo(() => types.filter((t) => {
    if (categoryFilter !== 'all' && (t.category ?? 'other') !== categoryFilter) return false;
    if (search && !t.name?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }), [types, search, categoryFilter]);

  const totalAssets = useMemo(() => types.reduce((s, t) => s + (t.itemCount ?? 0), 0), [types]);
  const assignedAssets = useMemo(() => types.reduce((s, t) => s + (t.assignedCount ?? 0), 0), [types]);
  const vehicleTypes = useMemo(() => types.filter((t) => (t.category ?? 'other') === 'vehicle').length, [types]);

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    await save({ name: form.name, details: form.details, status: form.status, isRentable: form.rentable, category: form.category }, { successMessage: editingId ? 'Asset type updated' : 'Asset type created', onSuccess: () => { invalidateCache(cacheKey); refetch(); setSheetOpen(false); } });
  };
  const handleDelete = async () => {
    await del(undefined, { successMessage: 'Asset type deleted', onSuccess: () => { invalidateCache(cacheKey); refetch(); setDeleteTarget(null); } });
  };

  const columns: ColumnDef<InventoryTemplate>[] = useMemo(() => [
    {
      id: 'name', accessorFn: (r) => r.name, header: ({ column }) => <SortHead label="Asset Type" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />,
      cell: ({ row }) => { const t = row.original; return (
        <div className="flex items-center gap-3">
          <CategoryTile category={t.category} />
          <div><p className="font-medium text-sm">{t.name}</p><div className="flex items-center gap-1.5 mt-0.5"><CategoryBadge category={t.category} />{t.rentable && <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-200">Rentable</Badge>}</div></div>
        </div>
      ); },
    },
    { id: 'category', accessorFn: (r) => getAssetCategory(r.category).label, header: ({ column }) => <SortHead label="Category" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />, cell: ({ getValue }) => <span className="text-sm">{getValue() as string}</span> },
    { id: 'itemCount', accessorFn: (r) => r.itemCount ?? 0, header: ({ column }) => <SortHead label="Assets" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />, cell: ({ row }) => <span className="text-sm tabular-nums flex items-center gap-1.5"><Boxes className="size-3.5 text-muted-foreground" />{row.original.itemCount ?? 0}</span> },
    { id: 'assigned', accessorFn: (r) => r.assignedCount ?? 0, header: ({ column }) => <SortHead label="Assigned" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} dir={column.getIsSorted()} />, cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.assignedCount ?? 0}</span> },
    { id: 'status', accessorFn: (r) => r.status ?? '', header: 'Status', cell: ({ row }) => <ResourceStatusBadge status={row.original.status} /> },
    {
      id: 'actions', header: () => null, cell: ({ row }) => { const t = row.original; return (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="sm" className="text-xs h-7 px-2.5 gap-1" onClick={(e) => { e.stopPropagation(); navigate(ROUTES.assetType(t.id)); }}>Manage <ExternalLink className="size-3" /></Button>
          <IconButton tooltip="Edit" onClick={(e) => { e.stopPropagation(); setEditingId(t.id); setForm({ name: t.name, details: t.details ?? '', status: t.status ?? 'start', rentable: t.rentable ?? false, category: t.category ?? 'other' }); setSheetOpen(true); }}><Pencil className="size-4" /></IconButton>
          <IconButton tooltip="Delete" className="text-destructive" onClick={(e) => { e.stopPropagation(); setDeleteTarget(t); }}><Trash2 className="size-4" /></IconButton>
        </div>
      ); },
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [navigate]);

  const table = useReactTable({ data: filtered, columns, state: { sorting }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 15 } } });

  return (
    <div className="space-y-6">
      <PageHeader title="Assets" description="Vehicles, tools, devices and equipment your company assigns to workers"
        action={<div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="gap-1.5"><Download className="size-4" />Import Type</Button><Button size="sm" onClick={() => { setEditingId(null); setForm(EMPTY_TYPE); setSheetOpen(true); }} className="gap-1.5"><Plus className="size-4" />New Asset Type</Button></div>}
      />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[{ label: 'Asset types', value: types.length, icon: <Package className="size-3.5 text-muted-foreground" />, tone: 'text-foreground' }, { label: 'Total assets', value: totalAssets, icon: <Boxes className="size-3.5 text-muted-foreground" />, tone: 'text-foreground' }, { label: 'Assigned', value: assignedAssets, icon: <UserCheck className="size-3.5 text-emerald-600" />, tone: 'text-emerald-600' }, { label: 'Vehicle types', value: vehicleTypes, icon: <Truck className="size-3.5 text-blue-600" />, tone: 'text-blue-600' }].map(({ label, value, icon, tone }) => (
          <div key={label} className="flex items-center gap-1.5">{icon}<span className="text-xs text-muted-foreground">{label}</span><span className={`text-sm font-semibold tabular-nums ${tone}`}>{loading ? <Skeleton className="h-4 w-6 inline-block" /> : value}</span></div>
        ))}
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input placeholder="Search asset types…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-8 text-sm bg-background" />
          </div>
          <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v || 'all')}>
            <SelectTrigger className="h-8 text-xs w-[160px] bg-background"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent><SelectItem value="all">All categories</SelectItem>{ASSET_CATEGORIES.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
          <div className="hidden sm:flex items-center text-xs text-muted-foreground ml-auto whitespace-nowrap">{table.getFilteredRowModel().rows.length} of {types.length}</div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>{table.getHeaderGroups().map((hg) => <TableRow key={hg.id} className="hover:bg-transparent border-b bg-muted/10">{hg.headers.map((h) => <TableHead key={h.id} className="h-10 px-4">{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</TableHead>)}</TableRow>)}</TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={columns.length} className="px-4 py-3"><Skeleton className="h-9 w-full" /></TableCell></TableRow>)
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow><TableCell colSpan={columns.length} className="py-16 text-center"><EmptyState icon={<Package className="size-6" />} title={search || categoryFilter !== 'all' ? 'No matching asset types' : 'No asset types yet'} description={search || categoryFilter !== 'all' ? 'Try adjusting your filters.' : 'Create an asset type to start tracking vehicles, tools and equipment.'} action={(!search && categoryFilter === 'all') ? { label: 'New Asset Type', onClick: () => { setEditingId(null); setForm(EMPTY_TYPE); setSheetOpen(true); } } : undefined} /></TableCell></TableRow>
              ) : (
                table.getRowModel().rows.map((row) => <TableRow key={row.id} className="cursor-pointer border-b last:border-0 hover:bg-muted/40 transition-colors" onClick={() => navigate(ROUTES.assetType(row.original.id))}>{row.getVisibleCells().map((c) => <TableCell key={c.id} className="px-4 py-2.5">{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>)}</TableRow>)
              )}
            </TableBody>
          </Table>
        </div>

        {!loading && table.getPageCount() > 1 && (
          <div className="flex items-center justify-end gap-1 px-4 py-3 border-t bg-muted/10">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Prev</Button>
            <span className="text-xs text-muted-foreground px-2">{table.getState().pagination.pageIndex + 1} / {table.getPageCount()}</span>
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</Button>
          </div>
        )}
      </div>

      <AssetTypeSheet open={sheetOpen} onOpenChange={setSheetOpen} editingId={editingId} form={form} setForm={setForm} onSave={handleSave} saving={saving} />
      <ImportAssetTypeSheet open={importOpen} onOpenChange={setImportOpen} onImported={() => { invalidateCache(cacheKey); refetch(); }} existingTypes={types} />
      <ConfirmDialog open={deleteTarget !== null} onOpenChange={(v) => !v && setDeleteTarget(null)} title="Delete Asset Type" description={`Delete "${deleteTarget?.name}" and all its assets? This cannot be undone.`} confirmLabel="Delete" destructive loading={deleting} onConfirm={handleDelete} />
    </div>
  );
}

// ─── Page entry (routes between list and manage view) ─────────────────────────

export function AssetsPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <AssetTypeManageView typeId={id} /> : <AssetTypesList />;
}

// ─── Import global asset type ─────────────────────────────────────────────────

function ImportAssetTypeSheet({ open, onOpenChange, onImported, existingTypes }: {
  open: boolean; onOpenChange: (v: boolean) => void; onImported: () => void; existingTypes: InventoryTemplate[];
}) {
  const { api } = useAuth();
  const { data, loading } = useApiQuery<InventoryTemplate[]>(api, open ? '/api/resource-center/inventory/templates/global' : null);
  const globalTypes = Array.isArray(data) ? data : [];
  const [importingId, setImportingId] = useState<string | null>(null);
  const existingNames = new Set(existingTypes.map((t) => t.name.toLowerCase()));

  const handleImport = async (t: InventoryTemplate) => {
    setImportingId(t.id);
    const res = await api.post('/api/resource-center/fork/inventory-template', { sourceGlobalId: t.id });
    setImportingId(null);
    if (res.ok) { toast.success(`${t.name} imported`); onImported(); } else toast.error((res as any).error ?? 'Failed to import asset type');
  };

  return (
    <FormSheet open={open} onOpenChange={onOpenChange} title="Import WhiteFleet Asset Type" description="Add a standard asset type from the WhiteFleet global library." onSave={() => onOpenChange(false)} saving={false} saveLabel="Done">
      <div className="space-y-3">
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}</div>
        ) : globalTypes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center"><Package className="size-8 text-muted-foreground mb-3" /><p className="font-medium text-sm">No global asset types found</p></div>
        ) : (
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-2">
            {globalTypes.map((t) => { const exists = existingNames.has(t.name.toLowerCase()); return (
              <div key={t.id} className={`flex items-center justify-between rounded-lg border p-3 ${exists ? 'bg-muted/30 opacity-70' : 'hover:border-primary/50'}`}>
                <div className="flex items-center gap-3"><CategoryTile category={t.category} /><div><p className="font-medium text-sm flex items-center gap-2">{t.name}<CategoryBadge category={t.category} /></p>{t.details && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{t.details}</p>}</div></div>
                <Button size="sm" variant={exists ? 'secondary' : 'default'} disabled={exists || importingId === t.id} onClick={() => handleImport(t)}>{importingId === t.id ? '⏳' : exists ? 'Imported' : 'Import'}</Button>
              </div>
            ); })}
          </div>
        )}
      </div>
    </FormSheet>
  );
}
