import React, { useState, useCallback, useEffect } from 'react';
import { Layers, Users, Pencil, Trash2, UserCog, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { useDebounce } from '@/hooks/use-debounce';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ResourceStatusBadge } from '@/components/shared/resource-status-badge';
import { FormSheet } from '@/components/shared/form-sheet';
import { StepWizard } from '@/components/shared/step-wizard';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useFormValidation } from '@/hooks/use-form-validation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { IconButton } from '@/components/shared/icon-button';
import type { CompanyGroup, GroupMember } from '@/types';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Search, ChevronUp, ChevronDown, ChevronsUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface DepartmentFormState {
  name: string;
  details: string;
  status: string;
  groupTags: string[];
  assignmentOption: string;
}

const EMPTY_FORM: DepartmentFormState = {
  name: '',
  details: '',
  status: 'start',
  groupTags: [],
  assignmentOption: 'manual',
};

function departmentToForm(g: CompanyGroup): DepartmentFormState {
  return {
    name: g.name,
    details: g.details,
    status: g.status ?? 'start',
    groupTags: g.groupTags,
    assignmentOption: g.assignmentOption,
  };
}

interface CompanyUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isAdmin?: boolean;
  profilePhoto: string | null;
}

// ─── Tag chip input ────────────────────────────────────────────────────────────

function TagChipInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [input, setInput] = useState('');

  const add = () => {
    const t = input.trim();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setInput('');
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          className="h-8 text-sm"
          placeholder="Add tag, press Enter…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <Badge key={t} variant="secondary" className="gap-1 text-xs">
              {t}
              <button
                type="button"
                className="hover:text-destructive"
                onClick={() => onChange(tags.filter((x) => x !== t))}
              >
                ×
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Member Avatar Stack ──────────────────────────────────────────────────────

function MemberStack({ members, extra }: { members: GroupMember[]; extra: number }) {
  const initials = (m: GroupMember) => m.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="flex items-center">
      <div className="flex -space-x-2">
        {members.slice(0, 4).map((m) => (
          <div
            key={m.id}
            className="size-7 rounded-full border-2 border-background bg-primary/10 text-primary text-[10px] font-semibold flex items-center justify-center overflow-hidden ring-1 ring-primary/20"
            title={m.name}
          >
            {m.profilePhoto
              ? <img src={m.profilePhoto} alt={m.name} className="size-full object-cover" />
              : initials(m)
            }
          </div>
        ))}
      </div>
      {extra > 0 && (
        <span className="ml-2 text-xs text-muted-foreground">+{extra}</span>
      )}
      {members.length === 0 && (
        <span className="text-xs text-muted-foreground">No members</span>
      )}
    </div>
  );
}

// ─── Field Error Helper ───────────────────────────────────────────────────────

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-destructive mt-1 flex items-center gap-1">
      <span className="size-1.5 rounded-full bg-destructive shrink-0 inline-block" />
      {message}
    </p>
  );
}

// ─── Department Form Wizard ───────────────────────────────────────────────────

const DEPT_DRAFT_KEY = 'wf_draft_department';

function DepartmentFormSheet({
  open,
  onOpenChange,
  title,
  form,
  setForm,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description: string;
  form: DepartmentFormState;
  setForm: (f: DepartmentFormState) => void;
  saving: boolean;
  onSave: () => void;
}) {
  const [wizardStep, setWizardStep] = useState(0);
  useEffect(() => { if (!open) setWizardStep(0); }, [open]);

  const { validateAll, clearError, getError } = useFormValidation<{ name: string }>({
    name: { required: true, message: 'Department name is required.' },
  });

  const set = (k: keyof DepartmentFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const steps = [
    { id: 'basic', title: 'Basic Info', description: 'Name, notes and status.', validate: () => validateAll({ name: form.name }) },
    { id: 'config', title: 'Configuration', description: 'Assignment mode and tags.' },
  ];

  return (
    <StepWizard open={open} onOpenChange={onOpenChange} title={title} steps={steps}
      currentStep={wizardStep} onStepChange={setWizardStep} onComplete={onSave}
      saving={saving} saveLabel="Save Department"
      draftKey={DEPT_DRAFT_KEY} draftState={form}
      onRestoreDraft={(draft) => setForm(draft as DepartmentFormState)}
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Department Name <span className="text-destructive">*</span></Label>
          <Input placeholder="e.g. Night Shift Team A" value={form.name}
            onChange={(e) => { set('name')(e); clearError('name'); }}
            onBlur={() => validateAll({ name: form.name })}
            className={getError('name') ? 'border-destructive focus-visible:ring-destructive/30' : ''}
          />
          <FieldError message={getError('name')} />
        </div>
        <div className="space-y-1.5">
          <Label>Notes</Label>
          <Textarea placeholder="Any notes about this department…" rows={3} value={form.details} onChange={set('details')} />
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select value={form.status ?? 'start'} onValueChange={(v) => setForm({ ...form, status: v as string })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="start">Active</SelectItem>
              <SelectItem value="pause">Paused</SelectItem>
              <SelectItem value="stop">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Worker Assignment Mode</Label>
          <Select value={form.assignmentOption ?? 'manual'} onValueChange={(v) => setForm({ ...form, assignmentOption: v as string })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="manual">Manual</SelectItem>
              <SelectItem value="pool">Pool</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Manual: supervisors assign individually. Pool: tasks available to all members.</p>
        </div>
        <div className="space-y-1.5">
          <Label>Tags</Label>
          <TagChipInput tags={form.groupTags} onChange={(tags) => setForm({ ...form, groupTags: tags })} />
          <p className="text-xs text-muted-foreground">Tags help with reporting and filtering.</p>
        </div>
      </div>
    </StepWizard>
  );
}

// ─── Manage Members Sheet ────────────────────────────────────────────────────

function ManageMembersSheet({
  department,
  onClose,
  onSuccess,
  companyId,
}: {
  department: CompanyGroup;
  onClose: () => void;
  onSuccess: () => void;
  companyId: string;
}) {
  const { api } = useAuth();
  const { userId } = useCompany();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data: allUsers, loading: usersLoading } = useApiQuery<CompanyUser[]>(
    api,
    `/api/resource-center/users?companyId=${companyId}`,
  );

  // Initialise member state from department
  const [memberIds, setMemberIds] = useState<Set<string>>(
    new Set(department.members.map((m) => m.id)),
  );
  const [leaderIds, setLeaderIds] = useState<Set<string>>(
    new Set(department.leaders.map((m) => m.id)),
  );

  const [saving, setSaving] = useState(false);

  const filteredUsers = (allUsers ?? []).filter((u) =>
    debouncedSearch
      ? u.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
        u.email.toLowerCase().includes(debouncedSearch.toLowerCase())
      : true,
  );

  const toggleMember = (id: string) => {
    const next = new Set(memberIds);
    if (next.has(id)) {
      next.delete(id);
      // Also remove from leaders
      const nextLeaders = new Set(leaderIds);
      nextLeaders.delete(id);
      setLeaderIds(nextLeaders);
    } else {
      next.add(id);
    }
    setMemberIds(next);
  };

  const toggleLeader = (id: string) => {
    const nextLeaders = new Set(leaderIds);
    if (nextLeaders.has(id)) nextLeaders.delete(id);
    else nextLeaders.add(id);
    setLeaderIds(nextLeaders);
  };

  const handleSave = async () => {
    setSaving(true);
    const result = await api.patch(
      `/api/resource-center/groups/${department.id}?companyId=${companyId}`,
      {
        memberIds: Array.from(memberIds),
        leaderIds: Array.from(leaderIds),
      },
    );
    setSaving(false);
    if (result.ok) {
      toast.success('Department members updated');
      onSuccess();
      onClose();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to update members');
    }
  };

  return (
    <FormSheet
      open={true}
      onOpenChange={(v) => { if (!v) onClose(); }}
      title={`Members — ${department.name}`}
      description="Add or remove workers and set department leaders."
      onSave={handleSave}
      saving={saving}
      saveLabel={saving ? 'Saving…' : 'Save Members'}
      size="default"
    >
      <div className="space-y-4">
        <div className="relative">
          <Input
            placeholder="Search workers…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-3"
          />
        </div>

        {/* Summary */}
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users className="size-3.5" />
            {memberIds.size} selected
          </span>
          {leaderIds.size > 0 && (
            <span className="flex items-center gap-1">
              <UserCog className="size-3.5" />
              {leaderIds.size} leader{leaderIds.size !== 1 ? 's' : ''}
            </span>
          )}
        </div>

        <Separator />

        {usersLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="space-y-1 max-h-[420px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No workers found</p>
            ) : (
              filteredUsers.map((u) => {
                const isMember = memberIds.has(u.id);
                const isLeader = leaderIds.has(u.id);
                const initials = u.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div
                    key={u.id}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-muted/50 transition-colors"
                  >
                    {/* Avatar */}
                    <div className="size-8 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {u.name} {u.id === String(userId) && <span className="text-muted-foreground text-xs font-normal ml-0.5">(you)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                    {/* Leader toggle (only if member and authorized) */}
                    {isMember && (u.role === 'supervisor' || u.isAdmin) && (
                      <button
                        type="button"
                        onClick={() => toggleLeader(u.id)}
                        title={isLeader ? 'Remove as leader' : 'Set as leader'}
                        className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${
                          isLeader
                            ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                            : 'text-muted-foreground border-input hover:border-amber-400'
                        }`}
                      >
                        {isLeader ? 'Leader' : 'Make leader'}
                      </button>
                    )}
                    {/* Check toggle */}
                    <button
                      type="button"
                      onClick={() => toggleMember(u.id)}
                      className={`size-6 rounded border flex items-center justify-center transition-colors shrink-0 ${
                        isMember
                          ? 'bg-primary border-primary text-primary-foreground'
                          : 'border-input bg-background hover:border-primary'
                      }`}
                    >
                      {isMember && <Check className="size-3.5" />}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </FormSheet>
  );
}

// ─── Departments Page ─────────────────────────────────────────────────────────────

export function DepartmentsPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();

  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const { data: rawDepartments, loading } = useApiQuery<CompanyGroup[]>(
    api,
    `/api/resource-center/groups?companyId=${companyId}&_k=${refreshKey}`,
  );

  const departments = React.useMemo(() => rawDepartments ?? [], [rawDepartments]);

  // Table State
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const [searchQ, setSearchQ] = useState('');

  // Filter Data
  const filteredDepartments = React.useMemo(() => {
    let result = departments;
    if (searchQ) {
      const q = searchQ.toLowerCase();
      result = result.filter((g) => 
        g.name.toLowerCase().includes(q) || 
        g.details.toLowerCase().includes(q) ||
        g.groupTags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return result;
  }, [departments, searchQ]);

  // Create
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<DepartmentFormState>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);

  // Edit
  const [editTarget, setEditTarget] = useState<CompanyGroup | null>(null);
  const [editForm, setEditForm] = useState<DepartmentFormState>(EMPTY_FORM);
  const [editing, setEditing] = useState(false);

  // Members
  const [membersTarget, setMembersTarget] = useState<CompanyGroup | null>(null);

  // Delete
  const [deleteTarget, setDeleteTarget] = useState<CompanyGroup | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleCreate = async () => {
    if (!createForm.name.trim()) { toast.error('Department name is required'); return; }
    setCreating(true);
    const result = await api.post(`/api/resource-center/groups?companyId=${companyId}`, {
      name: createForm.name.trim(),
      details: createForm.details.trim() || undefined,
      status: createForm.status,
      groupTags: createForm.groupTags,
      assignmentOption: createForm.assignmentOption,
    });
    setCreating(false);
    if (result.ok) {
      toast.success('Department created');
      setCreateOpen(false);
      setCreateForm(EMPTY_FORM);
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to create department');
    }
  };

  const openEdit = useCallback((g: CompanyGroup) => {
    setEditTarget(g);
    setEditForm(departmentToForm(g));
  }, []);

  const handleEdit = async () => {
    if (!editTarget) return;
    if (!editForm.name.trim()) { toast.error('Department name is required'); return; }
    setEditing(true);
    const result = await api.patch(
      `/api/resource-center/groups/${editTarget.id}?companyId=${companyId}`,
      {
        name: editForm.name.trim(),
        details: editForm.details.trim() || undefined,
        status: editForm.status,
        groupTags: editForm.groupTags,
        assignmentOption: editForm.assignmentOption,
      },
    );
    setEditing(false);
    if (result.ok) {
      toast.success('Department updated');
      setEditTarget(null);
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to update department');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const result = await api.delete(
      `/api/resource-center/groups/${deleteTarget.id}?companyId=${companyId}`,
    );
    setDeleting(false);
    setDeleteTarget(null);
    if (result.ok) {
      toast.success('Department deleted');
      refresh();
    } else {
      toast.error((result as { error?: string }).error ?? 'Failed to delete department');
    }
  };

  const columns: ColumnDef<CompanyGroup>[] = React.useMemo(() => [
    {
      id: 'name',
      accessorFn: (g) => g.name,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Department
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-sm">{row.original.name}</p>
          {row.original.groupTags.length > 0 && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {row.original.groupTags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">
                  {tag}
                </Badge>
              ))}
              {row.original.groupTags.length > 3 && (
                <span className="text-[10px] text-muted-foreground">+{row.original.groupTags.length - 3}</span>
              )}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      accessorFn: (g) => g.status,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => <ResourceStatusBadge status={row.original.status} />,
    },
    {
      id: 'members',
      header: 'Members',
      cell: ({ row }) => (
        <MemberStack members={row.original.membersPreview} extra={row.original.membersExtraCount} />
      ),
    },
    {
      id: 'owner',
      header: 'Owner / Leader',
      cell: ({ row }) =>
        row.original.owner ? (
          <div className="text-sm">
            <p className="font-medium">{row.original.owner.name}</p>
            <p className="text-xs text-muted-foreground capitalize">{row.original.owner.role}</p>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      id: 'assignmentOption',
      accessorFn: (g) => g.assignmentOption,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Assignment
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize text-xs">
          {row.original.assignmentOption}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-1">
          <IconButton tooltip="Manage members" className="size-8" onClick={() => setMembersTarget(row.original)}>
            <UserCog className="size-3.5" />
          </IconButton>
          <IconButton tooltip="Edit department" className="size-8" onClick={() => openEdit(row.original)}>
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            tooltip="Delete department"
            className="size-8 text-destructive hover:text-destructive"
            onClick={() => setDeleteTarget(row.original)}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      ),
    },
  ], [setMembersTarget, openEdit, setDeleteTarget]);

  const table = useReactTable({
    data: filteredDepartments,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader
          title="Departments"
          description="Organise employees into work departments for scheduling, tasks, and compliance."
        />
        <Button onClick={() => { setCreateForm(EMPTY_FORM); setCreateOpen(true); }}>
          + Create Department
        </Button>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b px-4 py-3 bg-muted/20 gap-3">
          <span className="text-sm text-muted-foreground font-medium">
            {loading ? 'Loading…' : `${departments.length} department${departments.length !== 1 ? 's' : ''}`}
          </span>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search departments..."
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              className="pl-8 h-8 text-sm"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent border-b bg-muted/10">
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className="h-10 px-4">
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                    Loading departments...
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center">
                    <EmptyState
                      icon={<Layers className="size-6" />}
                      title={departments.length === 0 ? "No departments yet" : "No results found"}
                      description={departments.length === 0 ? "Create a department to organise workers for rosters, tasks, and compliance workflows." : "Try adjusting your search query."}
                      action={departments.length === 0 ? { label: '+ Create Department', onClick: () => { setCreateForm(EMPTY_FORM); setCreateOpen(true); } } : undefined}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} className="hover:bg-muted/40 transition-colors border-b last:border-0">
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {!loading && table.getPageCount() > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t bg-muted/10">
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground">Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}</p>
              <Select value={String(table.getState().pagination.pageSize)} onValueChange={v => table.setPageSize(Number(v))}>
                <SelectTrigger className="h-7 text-xs w-[80px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[10, 15, 25, 50].map(size => <SelectItem key={size} value={String(size)} className="text-xs">{size} rows</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()}><ChevronsLeft className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight className="size-3.5" /></Button>
              <Button variant="outline" size="icon" className="size-7" onClick={() => table.setPageIndex(table.getPageCount() - 1)} disabled={!table.getCanNextPage()}><ChevronsRight className="size-3.5" /></Button>
            </div>
          </div>
        )}
      </div>

      {/* Create Sheet */}
      <DepartmentFormSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Department"
        description="Define a new worker department. Add members after creating the department."
        form={createForm}
        setForm={setCreateForm}
        saving={creating}
        onSave={handleCreate}
      />

      {/* Edit Sheet */}
      <DepartmentFormSheet
        open={editTarget !== null}
        onOpenChange={(v) => { if (!v) setEditTarget(null); }}
        title="Edit Department"
        description="Update this department's name, tags, and settings."
        form={editForm}
        setForm={setEditForm}
        saving={editing}
        onSave={handleEdit}
      />

      {/* Manage Members Sheet */}
      {membersTarget && (
        <ManageMembersSheet
          department={membersTarget}
          companyId={companyId}
          onClose={() => setMembersTarget(null)}
          onSuccess={refresh}
        />
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="Delete Department"
        description={`Delete the department "${deleteTarget?.name}"? This will also remove the department chat room. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
