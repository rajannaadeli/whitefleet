import { useState, useMemo, useCallback } from 'react';
import {
  Plus, CalendarOff, CheckCircle2, XCircle, Clock, Check, X, Settings2, Trash2, Edit,
  Search, ChevronUp, ChevronDown, ChevronsUpDown, Filter, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ListFilter, Tag
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { DataTable, type Column } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormSheet } from '@/components/shared/form-sheet';
import { StepWizard } from '@/components/shared/step-wizard';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { IconButton } from '@/components/shared/icon-button';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Switch } from '@/components/ui/switch';
import { usePersistedFilters } from '@/hooks/use-persisted-filter';
import {
  useReactTable,
  getCoreRowModel,
  
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

interface LeaveType {
  id: string;
  name: string;
  description: string | null;
  maxDays: number | null;
  color: string | null;
  isPaid: boolean;
  status: string;
}

interface LeaveRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string | null;
  leaveTypeId: string;
  leaveTypeName: string | null;
  leaveTypeColor: string | null;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewNotes?: string | null;
}

function LeaveStatusBadge({ status }: { status?: string | null }) {
  if (status === 'approved') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline"><CheckCircle2 className="mr-1 size-3" />Approved</Badge>;
  if (status === 'rejected') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline"><XCircle className="mr-1 size-3" />Rejected</Badge>;
  if (status === 'cancelled') return <Badge className="text-xs bg-slate-50 text-slate-600 border-slate-200" variant="outline">Cancelled</Badge>;
  return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline"><Clock className="mr-1 size-3" />Pending</Badge>;
}

export function LeavesPage() {
  const { api } = useAuth();
  const { role, userId } = useCompany();
  // Approve/reject is admin-only on the server; everyone else gets the "my leaves" view
  const canManageLeaves = role === 'admin';

  // Queries — api-client unwraps the { success, data } envelope to the bare array
  const { data: allRequestsData, loading: allReqLoading, refetch: refetchAll } = useApiQuery<LeaveRequest[]>(
    api!,
    canManageLeaves ? '/api/auth/leave-requests' : null,
  );
  const { data: myData, refetch: refetchMy } = useApiQuery<LeaveRequest[]>(
    api!,
    `/api/auth/leave-requests?userId=${userId}`,
  );
  const { data: typesData, loading: typesLoading, refetch: refetchTypes } = useApiQuery<LeaveType[]>(
    api!,
    '/api/auth/leave-types',
  );

  const allRequests = useMemo(() => (Array.isArray(allRequestsData) ? allRequestsData : []), [allRequestsData]);
  const myRequests = useMemo(() => (Array.isArray(myData) ? myData : []), [myData]);
  const leaveTypes = useMemo(() => (Array.isArray(typesData) ? typesData : []), [typesData]);

  // Table State
  const [sorting, setSorting] = useState<SortingState>([{ id: 'dates', desc: true }]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  // Persisted filters — survive page navigation within the session
  const { filters, setFilter, resetAll: resetFilters, hasActiveFilters } = usePersistedFilters('leaves', {
    search: '',
    status: 'all',
    type: 'all',
  });
  const searchQ = filters.search;
  const statusFilter = filters.status;
  const typeFilter = filters.type;

  const filteredRequests = useMemo(() => {
    let result = allRequests;
    if (statusFilter !== 'all') {
      result = result.filter((r) => r.status === statusFilter);
    }
    if (typeFilter !== 'all') {
      result = result.filter((r) => r.leaveTypeId === typeFilter);
    }
    if (searchQ) {
      const q = searchQ.toLowerCase();
      result = result.filter((r) =>
        r.userName.toLowerCase().includes(q) ||
        (r.reason ?? '').toLowerCase().includes(q) ||
        (r.leaveTypeName ?? '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [allRequests, statusFilter, typeFilter, searchQ]);

  // ── Request Form ──────────────────────────────────────────────────────────────
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyStep, setApplyStep] = useState(0);
  const [applyForm, setApplyForm] = useState({ leaveTypeId: '', startDate: '', endDate: '', reason: '' });
  const [applySaving, setApplySaving] = useState(false);

  const handleApply = async () => {
    if (!applyForm.leaveTypeId || !applyForm.startDate || !applyForm.endDate) {
      toast.error('Leave type, start date and end date are required');
      return;
    }
    setApplySaving(true);
    const result = await api!.post('/api/auth/leave-requests', applyForm);
    setApplySaving(false);
    if (result.ok) {
      toast.success('Leave request submitted');
      setApplyOpen(false);
      refetchMy();
      if (canManageLeaves) refetchAll();
    } else {
      toast.error((result as any).error ?? 'Failed to apply for leave');
    }
  };

  // ── Leave Type Form ───────────────────────────────────────────────────────────
  const [typeOpen, setTypeOpen] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeForm, setTypeForm] = useState({ name: '', description: '', maxDays: '', isPaid: true });
  const [typeSaving, setTypeSaving] = useState(false);
  const [deletingTypeId, setDeletingTypeId] = useState<string | null>(null);
  const [deleteTypeLoading, setDeleteTypeLoading] = useState(false);

  const openAddType = () => {
    setEditingTypeId(null);
    setTypeForm({ name: '', description: '', maxDays: '', isPaid: true });
    setTypeOpen(true);
  };

  const openEditType = (t: LeaveType) => {
    setEditingTypeId(t.id);
    setTypeForm({ name: t.name, description: t.description ?? '', maxDays: t.maxDays ? String(t.maxDays) : '', isPaid: t.isPaid });
    setTypeOpen(true);
  };

  const handleTypeSave = async () => {
    if (!typeForm.name.trim()) { toast.error('Name is required'); return; }
    setTypeSaving(true);
    const payload = { name: typeForm.name.trim(), description: typeForm.description, maxDays: typeForm.maxDays ? parseInt(typeForm.maxDays) : null, isPaid: typeForm.isPaid };
    const result = editingTypeId
      ? await api!.patch(`/api/auth/leave-types/${editingTypeId}`, payload)
      : await api!.post('/api/auth/leave-types', payload);
    setTypeSaving(false);
    if (result.ok) {
      toast.success(editingTypeId ? 'Leave type updated' : 'Leave type created');
      setTypeOpen(false);
      refetchTypes();
    } else {
      toast.error((result as any).error ?? 'Failed to save');
    }
  };

  const handleDeleteType = async () => {
    if (!deletingTypeId) return;
    setDeleteTypeLoading(true);
    const result = await api!.delete(`/api/auth/leave-types/${deletingTypeId}`);
    setDeleteTypeLoading(false);
    if (result.ok) {
      toast.success('Leave type deleted');
      setDeletingTypeId(null);
      refetchTypes();
    } else {
      toast.error((result as any).error ?? 'Failed to delete');
    }
  };

  // ── Approve / Reject ──────────────────────────────────────────────────────────
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [rejectSaving, setRejectSaving] = useState(false);

  const handleApprove = useCallback(async (id: string) => {
    const result = await api!.patch(`/api/auth/leave-requests/${id}/approve`, {});
    if (result.ok) { toast.success('Request approved'); refetchAll(); }
    else toast.error((result as any).error ?? 'Failed to approve');
  }, [api, refetchAll]);

  const handleRejectSave = async () => {
    if (!rejectingId) return;
    setRejectSaving(true);
    const result = await api!.patch(`/api/auth/leave-requests/${rejectingId}/reject`, { reviewNotes: rejectNotes });
    setRejectSaving(false);
    if (result.ok) { toast.success('Request rejected'); setRejectOpen(false); refetchAll(); }
    else toast.error((result as any).error ?? 'Failed to reject');
  };

  // ── Cancel ────────────────────────────────────────────────────────────────────
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);

  const handleCancel = async () => {
    if (!cancellingId) return;
    setCancelLoading(true);
    const result = await api!.delete(`/api/auth/leave-requests/${cancellingId}`);
    setCancelLoading(false);
    if (result.ok) {
      toast.success('Request cancelled');
      setCancellingId(null);
      refetchMy();
      if (canManageLeaves) refetchAll();
    } else {
      toast.error((result as any).error ?? 'Failed to cancel');
    }
  };

  const columns: ColumnDef<LeaveRequest>[] = useMemo(() => [
    {
      id: 'worker',
      accessorFn: (r) => r.userName,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Worker
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => <div className="font-medium text-sm">{row.original.userName}</div>,
    },
    {
      id: 'type',
      accessorFn: (r) => r.leaveTypeName,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Type
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full shrink-0" style={{ backgroundColor: row.original.leaveTypeColor ?? '#94a3b8' }} />
          <span className="text-sm truncate">{row.original.leaveTypeName ?? '—'}</span>
        </div>
      ),
    },
    {
      id: 'dates',
      accessorFn: (r) => r.startDate,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Duration
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">
            {format(new Date(row.original.startDate), 'd MMM')} – {format(new Date(row.original.endDate), 'd MMM')}
          </span>
          <span className="text-[10px] text-muted-foreground">{row.original.totalDays} days</span>
        </div>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      cell: ({ row }) => <span className="text-xs text-muted-foreground line-clamp-1 max-w-[200px]">{row.original.reason ?? '—'}</span>,
    },
    {
      id: 'status',
      accessorFn: (r) => r.status,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => <LeaveStatusBadge status={getValue() as string} />,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const r = row.original;
        if (r.status !== 'pending') return null;
        return (
          <div className="flex justify-end gap-1">
            <IconButton tooltip="Approve" variant="ghost" className="size-8" onClick={() => handleApprove(r.id)}>
              <Check className="size-3.5 text-emerald-600" />
            </IconButton>
            <IconButton tooltip="Reject" variant="ghost" className="size-8" onClick={() => { setRejectingId(r.id); setRejectNotes(''); setRejectOpen(true); }}>
              <X className="size-3.5 text-red-600" />
            </IconButton>
          </div>
        );
      },
    },
  ], [handleApprove]);

  const table = useReactTable({
    data: filteredRequests,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const typeColumns: Column<LeaveType>[] = [
    { key: 'name', header: 'Name', cell: (t) => <span className="font-medium">{t.name}</span> },
    { key: 'paid', header: 'Type', cell: (t) => <Badge variant={t.isPaid ? 'default' : 'secondary'}>{t.isPaid ? 'Paid' : 'Unpaid'}</Badge> },
    { key: 'max', header: 'Allowance', cell: (t) => t.maxDays ? `${t.maxDays} days/yr` : 'Unlimited' },
    { key: 'desc', header: 'Description', cell: (t) => <span className="text-sm text-muted-foreground">{t.description ?? '—'}</span> },
    {
      key: 'actions', header: '', className: 'w-24 text-right',
      cell: (t) => (
        <div className="flex justify-end gap-1">
          <IconButton tooltip="Edit" variant="ghost" onClick={() => openEditType(t)}><Edit className="size-4" /></IconButton>
          <IconButton tooltip="Delete" variant="ghost" onClick={() => setDeletingTypeId(t.id)}><Trash2 className="size-4 text-destructive" /></IconButton>
        </div>
      ),
    },
  ];

  // ── Render ────────────────────────────────────────────────────────────────────
  const renderApplyTab = () => (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold">My Leave History</h3>
        <Button onClick={() => { setApplyForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '' }); setApplyOpen(true); }}>
          <Plus className="mr-2 size-4" />Apply for Leave
        </Button>
      </div>
      <div className="rounded-xl border bg-card p-4">
        {/* We'll keep this one simple for now or use buildReqColumns legacy style if we want to avoid extra complexity, 
            but for consistency, let's just use a simple display or a separate TanStack if needed. 
            For now, I'll just fix the variable name which changed in my state update. */}
        {myRequests.length === 0 ? (
          <EmptyState
            icon={<CalendarOff className="size-6" />}
            title="No leave history"
            description="You haven't requested any time off."
            action={{ label: 'Apply for leave', onClick: () => { setApplyForm({ leaveTypeId: '', startDate: '', endDate: '', reason: '' }); setApplyOpen(true); } }}
          />
        ) : (
          <div className="space-y-2">
            {myRequests.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full" style={{ backgroundColor: r.leaveTypeColor ?? '#ccc' }} />
                    <span className="font-medium text-sm">{r.leaveTypeName}</span>
                    <LeaveStatusBadge status={r.status} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(new Date(r.startDate), 'd MMM')} – {format(new Date(r.endDate), 'd MMM')} ({r.totalDays} days)
                  </p>
                </div>
                {r.status === 'pending' && (
                  <IconButton tooltip="Cancel" variant="ghost" onClick={() => setCancellingId(r.id)}>
                    <Trash2 className="size-4 text-destructive" />
                  </IconButton>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Leave Management" description="Manage time off, sick leave, and annual leave" />

      {canManageLeaves ? (
        <Tabs defaultValue="requests" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="requests">Team Requests</TabsTrigger>
            <TabsTrigger value="apply">My Leaves</TabsTrigger>
            <TabsTrigger value="types">Leave Types</TabsTrigger>
          </TabsList>

          <TabsContent value="requests" className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Pending Review</p><p className="mt-1 text-3xl font-bold text-amber-600">{allRequests.filter((r) => r.status === 'pending').length}</p></CardContent></Card>
              <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Approved</p><p className="mt-1 text-3xl font-bold text-emerald-600">{allRequests.filter((r) => r.status === 'approved').length}</p></CardContent></Card>
              <Card><CardContent className="pt-5"><p className="text-sm text-muted-foreground">Total Requests</p><p className="mt-1 text-3xl font-bold">{allRequests.length}</p></CardContent></Card>
            </div>
            <div className="rounded-xl border bg-card overflow-hidden">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
                <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search by name or reason..."
                    value={searchQ}
                    onChange={(e) => setFilter('search', e.target.value)}
                    className="pl-8 h-8 text-sm"
                  />
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <Select value={statusFilter} onValueChange={(v) => setFilter('status', v || 'all')}>
                    <SelectTrigger className="h-8 text-xs w-[120px]">
                      <ListFilter className="size-3.5 mr-2" />
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={typeFilter} onValueChange={(v) => setFilter('type', v || 'all')}>
                    <SelectTrigger className="h-8 text-xs w-[140px]">
                      <Tag className="size-3.5 mr-2" />
                      <SelectValue placeholder="All Types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      {leaveTypes.map((t) => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <DropdownMenu>
                    <DropdownMenuTrigger render={
                      <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                        <Filter className="size-3.5" />
                        Columns
                      </Button>
                    } />
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuGroup>
                        <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {table.getAllColumns().filter(col => col.getCanHide()).map(col => (
                          <DropdownMenuCheckboxItem key={col.id} className="capitalize text-xs" checked={col.getIsVisible()} onCheckedChange={v => col.toggleVisibility(v)}>
                            {col.id}
                          </DropdownMenuCheckboxItem>
                        ))}
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="h-8 px-2.5 text-xs rounded-md border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-border/80 transition-colors flex items-center gap-1"
                    >
                      <X className="size-3" /> Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Table */}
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
                    {allReqLoading ? (
                      <TableRow>
                        <TableCell colSpan={columns.length} className="h-24 text-center text-sm text-muted-foreground">
                          Loading requests...
                        </TableCell>
                      </TableRow>
                    ) : table.getRowModel().rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={columns.length} className="py-16 text-center">
                          <EmptyState title="No requests found" description="Try adjusting your filters or search." icon={<CalendarOff className="size-8 opacity-20" />} />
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
              {!allReqLoading && table.getPageCount() > 1 && (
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
          </TabsContent>

          <TabsContent value="apply">{renderApplyTab()}</TabsContent>

          <TabsContent value="types" className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-semibold">Leave Policies</h3>
              <Button onClick={openAddType}><Plus className="mr-2 size-4" />Add Type</Button>
            </div>
            <div className="rounded-xl border bg-card p-4">
              <DataTable
                columns={typeColumns}
                data={leaveTypes}
                loading={typesLoading}
                searchable
                searchKeys={['name', 'description'] as any}
                searchPlaceholder="Search policies..."
                rowKey={(t) => t.id}
                emptyState={<EmptyState title="No leave types" description="Define the types of leave your company offers." icon={<Settings2 className="size-6" />} action={{ label: 'Add Type', onClick: openAddType }} />}
              />
            </div>
          </TabsContent>
        </Tabs>
      ) : (
        renderApplyTab()
      )}

      {/* Apply for Leave — 2-step wizard */}
      <StepWizard
        open={applyOpen}
        onOpenChange={(v) => { setApplyOpen(v); if (!v) setApplyStep(0); }}
        title="Apply for Leave"
        steps={[
          {
            id: 'type',
            title: 'Leave Type',
            description: 'Select the category of leave you are applying for.',
            validate: () => {
              if (!applyForm.leaveTypeId) return 'Please select a leave type.';
              return true;
            },
          },
          {
            id: 'dates',
            title: 'Dates & Reason',
            description: 'Set the start/end dates and briefly explain your reason.',
            validate: () => {
              if (!applyForm.startDate || !applyForm.endDate) return 'Both start and end dates are required.';
              if (applyForm.endDate < applyForm.startDate) return 'End date cannot be before start date.';
              return true;
            },
          },
        ]}
        currentStep={applyStep}
        onStepChange={setApplyStep}
        onComplete={handleApply}
        saving={applySaving}
        saveLabel="Submit Request"
      >
        {/* Step 1 — Leave Type */}
        <div className="space-y-4">
          {leaveTypes.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              <p className="font-medium">No leave types configured</p>
              <p className="text-xs mt-1">Ask your administrator to set up leave policies first.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {leaveTypes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setApplyForm((f) => ({ ...f, leaveTypeId: t.id }))}
                  className={`w-full text-left rounded-xl border px-4 py-3 transition-all ${
                    applyForm.leaveTypeId === t.id
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                      : 'hover:border-primary/30 hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="size-3 rounded-full shrink-0"
                      style={{ backgroundColor: t.color ?? '#94a3b8' }}
                    />
                    <div>
                      <p className="text-sm font-medium">{t.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {t.isPaid ? 'Paid' : 'Unpaid'}
                        {t.maxDays ? ` · Max ${t.maxDays} days/yr` : ' · Unlimited'}
                      </p>
                    </div>
                    {applyForm.leaveTypeId === t.id && (
                      <span className="ml-auto text-[10px] font-bold text-primary">✓</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Step 2 — Dates & Reason */}
        <div className="space-y-4">
          {applyForm.leaveTypeId && (() => {
            const t = leaveTypes.find(x => x.id === applyForm.leaveTypeId);
            return t ? (
              <div className="flex items-center gap-3 rounded-xl bg-muted/50 border px-4 py-2.5">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: t.color ?? '#94a3b8' }} />
                <div>
                  <p className="text-xs text-muted-foreground">Selected type</p>
                  <p className="text-sm font-medium">{t.name}</p>
                </div>
              </div>
            ) : null;
          })()}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Start Date <span className="text-destructive">*</span></Label>
              <Input type="date" value={applyForm.startDate} onChange={(e) => setApplyForm((f) => ({ ...f, startDate: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>End Date <span className="text-destructive">*</span></Label>
              <Input type="date" value={applyForm.endDate} min={applyForm.startDate} onChange={(e) => setApplyForm((f) => ({ ...f, endDate: e.target.value }))} />
            </div>
          </div>
          {applyForm.startDate && applyForm.endDate && applyForm.endDate >= applyForm.startDate && (
            <div className="text-xs text-muted-foreground px-1">
              Duration: <strong className="text-foreground">
                {Math.ceil((new Date(applyForm.endDate).getTime() - new Date(applyForm.startDate).getTime()) / 86400000) + 1} day(s)
              </strong>
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Reason <span className="text-muted-foreground text-xs">(optional)</span></Label>
            <Textarea
              placeholder="Briefly describe the reason…"
              value={applyForm.reason}
              onChange={(e) => setApplyForm((f) => ({ ...f, reason: e.target.value }))}
              rows={3}
            />
          </div>
        </div>
      </StepWizard>

      {/* Leave Type Form */}
      <FormSheet
        open={typeOpen}
        onOpenChange={setTypeOpen}
        title={editingTypeId ? 'Edit Leave Type' : 'Add Leave Type'}
        description="Configure a leave policy for your company."
        onSave={handleTypeSave}
        saving={typeSaving}
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2"><Label>Name <span className="text-destructive">*</span></Label><Input placeholder="e.g. Annual Leave" value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} /></div>
          <div className="space-y-2"><Label>Description</Label><Input placeholder="Internal notes" value={typeForm.description} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} /></div>
          <div className="space-y-2"><Label>Max Days Per Year</Label><Input type="number" placeholder="Leave empty for unlimited" value={typeForm.maxDays} onChange={(e) => setTypeForm({ ...typeForm, maxDays: e.target.value })} min="1" /></div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div className="space-y-0.5">
              <Label>Paid Leave</Label>
              <p className="text-xs text-muted-foreground">Workers receive base pay for these days</p>
            </div>
            <Switch checked={typeForm.isPaid} onCheckedChange={(v) => setTypeForm({ ...typeForm, isPaid: v })} />
          </div>
        </div>
      </FormSheet>

      {/* Reject Form */}
      <FormSheet
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title="Reject Request"
        description="Provide a reason for rejecting this leave request."
        onSave={handleRejectSave}
        saving={rejectSaving}
        saveLabel="Reject"
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2"><Label>Notes</Label><Textarea placeholder="Explain why this was rejected..." value={rejectNotes} onChange={(e) => setRejectNotes(e.target.value)} rows={4} /></div>
        </div>
      </FormSheet>

      <ConfirmDialog
        open={!!deletingTypeId}
        onOpenChange={(open) => { if (!open) setDeletingTypeId(null); }}
        title="Delete Leave Type"
        description="Are you sure? Existing requests using this type will not be deleted."
        onConfirm={handleDeleteType}
        destructive
        confirmLabel="Delete"
        loading={deleteTypeLoading}
      />
      <ConfirmDialog
        open={!!cancellingId}
        onOpenChange={(open) => { if (!open) setCancellingId(null); }}
        title="Cancel Leave Request"
        description="Are you sure you want to cancel this pending leave request?"
        onConfirm={handleCancel}
        destructive
        confirmLabel="Cancel Request"
        loading={cancelLoading}
      />
    </div>
  );
}
