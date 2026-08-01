import { useState, useMemo, useCallback } from 'react';
import { format, subDays, isToday, parseISO } from 'date-fns';
import {
  Clock, CheckCircle2, XCircle, Plus, Trash2, Edit,
  Search, ChevronUp, ChevronDown, ChevronsUpDown,
  Filter, X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Download, Calendar, User, ListFilter
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { FormSheet } from '@/components/shared/form-sheet';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { IconButton } from '@/components/shared/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';

import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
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

// ─── Types ────────────────────────────────────────────────────────────────────

interface AttendanceRecord {
  id: string | number;
  userId: string;
  userName: string;
  userEmail: string | null;
  profilePhoto: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInStatus: string | null;
  checkOutStatus: string | null;
  durationMinutes: number | null;
  rosterName: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status?: string | null }) {
  if (!status || status === 'present') return <Badge className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200" variant="outline">Present</Badge>;
  if (status === 'late') return <Badge className="text-xs bg-amber-50 text-amber-700 border-amber-200" variant="outline">Late</Badge>;
  if (status === 'absent') return <Badge className="text-xs bg-red-50 text-red-600 border-red-200" variant="outline">Absent</Badge>;
  return <Badge variant="secondary" className="text-xs capitalize">{status}</Badge>;
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

function TableSkeleton() {
  return (
    <div className="space-y-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 border-b">
          <Skeleton className="size-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-md" />
        </div>
      ))}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function AttendancePage() {
  const { api } = useAuth();
  const { role } = useCompany();
  // Admins see the whole company; the server scopes supervisors to the
  // departments they lead on /team-attendance and /team-users.
  const canManageTeam = role === 'admin' || role === 'supervisor';

  // Date Filters
  const [fromDate, setFromDate] = useState(() => format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [toDate, setToDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  
  // Table state
  const [sorting, setSorting] = useState<SortingState>([{ id: 'date', desc: true }]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [workerFilter, setWorkerFilter] = useState('all');

  // Fetch Attendance Records
  const teamPath = canManageTeam
    ? `/api/auth/team-attendance?from=${fromDate}&to=${toDate}`
    : null;

  // api-client unwraps the { success, data } envelope, so the hook returns the bare array
  const { data: teamData, loading: teamLoading, refetch: refetchTeam } = useApiQuery<AttendanceRecord[]>(
    api!,
    teamPath,
  );

  const { data: membersData } = useApiQuery<Array<{ id: string; first_name: string | null; last_name: string | null; email: string | null }>>(
    api!,
    canManageTeam ? '/api/auth/team-users?take=100' : null,
  );

  const { data: myData, loading: myLoading } = useApiQuery<{ attendance?: any[] }>(
    api!,
    '/api/auth/employee-work-context',
  );

  const rawRecords = useMemo(() => (Array.isArray(teamData) ? teamData : []), [teamData]);
  const myRecords = useMemo(() => myData?.attendance ?? [], [myData]);

  const workers = useMemo(() => {
    return (Array.isArray(membersData) ? membersData : []).map((u) => ({
      id: String(u.id),
      name: [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || 'Unknown',
    }));
  }, [membersData]);

  // Filter Data
  const filteredData = useMemo(() => {
    let result = rawRecords;
    if (statusFilter !== 'all') {
      result = result.filter(r => (r.checkInStatus || 'present') === statusFilter);
    }
    if (workerFilter !== 'all') {
      result = result.filter(r => r.userId === workerFilter);
    }
    if (searchQ) {
      const q = searchQ.toLowerCase();
      result = result.filter(r => 
        r.userName.toLowerCase().includes(q) || 
        (r.userEmail || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [rawRecords, statusFilter, workerFilter, searchQ]);

  // Form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    userId: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    checkInTime: '09:00',
    checkOutTime: '17:00',
    checkInStatus: 'present',
  });

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormState({ userId: '', date: format(new Date(), 'yyyy-MM-dd'), checkInTime: '09:00', checkOutTime: '17:00', checkInStatus: 'present' });
    setIsFormOpen(true);
  };

  const handleOpenEdit = useCallback((rec: AttendanceRecord) => {
    setEditingId(String(rec.id));
    const inDate = rec.checkInTime ? parseISO(rec.checkInTime) : new Date();
    setFormState({
      userId: rec.userId,
      date: format(inDate, 'yyyy-MM-dd'),
      checkInTime: rec.checkInTime ? format(parseISO(rec.checkInTime), 'HH:mm') : '09:00',
      checkOutTime: rec.checkOutTime ? format(parseISO(rec.checkOutTime), 'HH:mm') : '',
      checkInStatus: rec.checkInStatus ?? 'present',
    });
    setIsFormOpen(true);
  }, []);

  const handleSave = async () => {
    if (!formState.userId) { toast.error('Worker is required'); return; }
    setSaving(true);
    try {
      const checkInDt = new Date(`${formState.date}T${formState.checkInTime}:00`);
      let checkOutDt: Date | null = null;
      if (formState.checkOutTime) {
        checkOutDt = new Date(`${formState.date}T${formState.checkOutTime}:00`);
        if (checkOutDt < checkInDt) checkOutDt.setDate(checkOutDt.getDate() + 1);
      }
      const payload = {
        userId: formState.userId,
        checkInTime: checkInDt.toISOString(),
        checkOutTime: checkOutDt?.toISOString() ?? null,
        checkInStatus: formState.checkInStatus,
      };

      let result;
      if (editingId) {
        result = await api!.patch(`/api/auth/team-attendance/${editingId}`, payload);
      } else {
        result = await api!.post('/api/auth/team-attendance', payload);
      }

      if (result.ok) {
        toast.success(editingId ? 'Record updated' : 'Record created');
        setIsFormOpen(false);
        refetchTeam();
      } else {
        toast.error((result as any).error ?? 'Failed to save');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleteLoading(true);
    const result = await api!.delete(`/api/auth/team-attendance/${deletingId}`);
    setDeleteLoading(false);
    if (result.ok) {
      toast.success('Record deleted');
      setDeletingId(null);
      refetchTeam();
    } else {
      toast.error((result as any).error ?? 'Failed to delete');
    }
  };

  const handleExport = () => {
    if (filteredData.length === 0) { toast.error('No data to export'); return; }
    const headers = ['Worker', 'Email', 'Date', 'Clock In', 'Clock Out', 'Duration', 'Status'];
    const rows = filteredData.map(r => [
      r.userName,
      r.userEmail || '',
      r.checkInTime ? format(parseISO(r.checkInTime), 'yyyy-MM-dd') : '',
      r.checkInTime ? format(parseISO(r.checkInTime), 'HH:mm') : '',
      r.checkOutTime ? format(parseISO(r.checkOutTime), 'HH:mm') : '',
      r.durationMinutes ? `${Math.floor(r.durationMinutes / 60)}h ${r.durationMinutes % 60}m` : '',
      r.checkInStatus || 'present'
    ]);
    
    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `attendance_${fromDate}_to_${toDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Exported to CSV');
  };

  // ── TanStack Columns ──
  const columns: ColumnDef<AttendanceRecord>[] = useMemo(() => [
    {
      id: 'worker',
      accessorFn: (row) => row.userName,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Worker
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <Avatar className="size-8 shrink-0">
            <AvatarImage src={row.original.profilePhoto ?? ''} />
            <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-bold">
              {row.original.userName.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{row.original.userName}</p>
            {row.original.userEmail && <p className="text-[10px] text-muted-foreground truncate">{row.original.userEmail}</p>}
          </div>
        </div>
      ),
    },
    {
      id: 'date',
      accessorFn: (row) => row.checkInTime,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Date
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => {
        const val = getValue() as string;
        return <span className="text-sm">{val ? format(parseISO(val), 'EEE, d MMM yyyy') : '—'}</span>;
      },
    },
    {
      id: 'time',
      header: 'In → Out',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5 text-xs">
          <Clock className="size-3 text-muted-foreground" />
          <span>
            {row.original.checkInTime ? format(parseISO(row.original.checkInTime), 'HH:mm') : '—'}
          </span>
          <span className="text-muted-foreground opacity-50">→</span>
          <span>
            {row.original.checkOutTime ? format(parseISO(row.original.checkOutTime), 'HH:mm') : '—'}
          </span>
        </div>
      ),
    },
    {
      id: 'duration',
      accessorFn: (row) => row.durationMinutes,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Duration
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => {
        const d = getValue() as number;
        if (!d) return <span className="text-xs text-muted-foreground">—</span>;
        return <span className="text-sm font-medium tabular-nums">{Math.floor(d / 60)}h {d % 60}m</span>;
      },
    },
    {
      id: 'status',
      accessorFn: (row) => row.checkInStatus,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
    },
    {
      id: 'actions',
      header: () => null,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1">
          <IconButton tooltip="Edit" variant="ghost" className="size-8" onClick={() => handleOpenEdit(row.original)}><Edit className="size-3.5" /></IconButton>
          <IconButton tooltip="Delete" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => setDeletingId(String(row.original.id))}><Trash2 className="size-3.5" /></IconButton>
        </div>
      ),
    },
  ], [handleOpenEdit]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const renderTeamView = () => {
    const onTimeCount = rawRecords.filter((r) => (r.checkInStatus || 'present') === 'present').length;
    const lateCount = rawRecords.filter((r) => r.checkInStatus === 'late').length;
    const absentCount = rawRecords.filter((r) => r.checkInStatus === 'absent').length;

    return (
      <div className="space-y-6">
        {/* Quick Stats */}
        <div className="grid gap-4 sm:grid-cols-4">
          <Card className="shadow-sm border-slate-200/60">
            <CardContent className="pt-5 flex items-center gap-4">
              <div className="p-2 rounded-lg bg-indigo-50"><Clock className="size-5 text-indigo-600" /></div>
              <div><p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total</p><h3 className="text-2xl font-bold">{rawRecords.length}</h3></div>
            </CardContent>
          </Card>
          <Card className="shadow-sm border-emerald-200/60">
            <CardContent className="pt-5 flex items-center gap-4">
              <div className="p-2 rounded-lg bg-emerald-50"><CheckCircle2 className="size-5 text-emerald-600" /></div>
              <div><p className="text-[11px] font-medium text-emerald-600 uppercase tracking-wider">On Time</p><h3 className="text-2xl font-bold text-emerald-800">{onTimeCount}</h3></div>
            </CardContent>
          </Card>
          <Card className="shadow-sm border-amber-200/60">
            <CardContent className="pt-5 flex items-center gap-4">
              <div className="p-2 rounded-lg bg-amber-50"><Clock className="size-5 text-amber-600" /></div>
              <div><p className="text-[11px] font-medium text-amber-600 uppercase tracking-wider">Late</p><h3 className="text-2xl font-bold text-amber-800">{lateCount}</h3></div>
            </CardContent>
          </Card>
          <Card className="shadow-sm border-rose-200/60">
            <CardContent className="pt-5 flex items-center gap-4">
              <div className="p-2 rounded-lg bg-rose-50"><XCircle className="size-5 text-rose-600" /></div>
              <div><p className="text-[11px] font-medium text-rose-600 uppercase tracking-wider">Absent</p><h3 className="text-2xl font-bold text-rose-800">{absentCount}</h3></div>
            </CardContent>
          </Card>
        </div>

        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          {/* Toolbar */}
          <div className="flex flex-col xl:flex-row items-start xl:items-center gap-3 px-4 py-3 border-b bg-muted/20">
            {/* Search */}
            <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="Search worker name..."
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                className="pl-8 h-8 text-sm bg-background border-slate-200"
              />
              {searchQ && (
                <button onClick={() => setSearchQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Filter Group */}
            <div className="flex items-center gap-2 flex-wrap w-full xl:w-auto">
              {/* Date Range */}
              <div className="flex items-center gap-1.5 p-1 bg-background rounded-lg border border-slate-200 shadow-sm pr-2">
                <Calendar className="size-3.5 ml-1 text-muted-foreground" />
                <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-6 w-32 border-0 bg-transparent text-[11px] p-0 focus-visible:ring-0" />
                <span className="text-[10px] text-muted-foreground">to</span>
                <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-6 w-32 border-0 bg-transparent text-[11px] p-0 focus-visible:ring-0" />
              </div>

              {/* Status Filter */}
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v || '')}>
                <SelectTrigger className="h-8 text-[11px] w-[110px] bg-background border-slate-200">
                  <ListFilter className="size-3 mr-1.5 opacity-50" />
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="present">Present</SelectItem>
                  <SelectItem value="late">Late</SelectItem>
                  <SelectItem value="absent">Absent</SelectItem>
                </SelectContent>
              </Select>

              {/* Worker Filter */}
              <Select value={workerFilter} onValueChange={(v) => setWorkerFilter(v || '')}>
                <SelectTrigger className="h-8 text-[11px] w-[140px] bg-background border-slate-200">
                  <User className="size-3 mr-1.5 opacity-50" />
                  <SelectValue placeholder="All Workers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Workers</SelectItem>
                  {workers.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                </SelectContent>
              </Select>

              {/* Column Settings */}
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-8 text-[11px] gap-1.5 bg-background border-slate-200" />}>
                  <Filter className="size-3" /> Columns
                </DropdownMenuTrigger>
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

              <div className="flex-1 xl:hidden"></div>

              <div className="flex items-center gap-1.5 ml-auto">
                <Button variant="outline" size="sm" onClick={handleExport} className="h-8 text-[11px] gap-1.5 bg-background border-slate-200">
                  <Download className="size-3" /> Export
                </Button>
                <Button size="sm" onClick={handleOpenCreate} className="h-8 text-[11px] gap-1.5 px-3">
                  <Plus className="size-3" /> Add Record
                </Button>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} className="hover:bg-transparent border-b bg-slate-50/50">
                    {headerGroup.headers.map((header) => (
                      <TableHead key={header.id} className="h-10 px-4">
                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {teamLoading ? (
                  <TableRow><TableCell colSpan={columns.length} className="p-0"><TableSkeleton /></TableCell></TableRow>
                ) : table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} className="py-20 text-center">
                      <EmptyState title="No records found" description="Try adjusting your filters or date range." icon={<Clock className="size-8 opacity-20" />} />
                    </TableCell>
                  </TableRow>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id} className="hover:bg-slate-50/50 transition-colors border-b last:border-0">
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
          {!teamLoading && table.getPageCount() > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t bg-slate-50/30">
              <div className="flex items-center gap-2">
                <p className="text-[11px] text-muted-foreground">Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}</p>
                <Select value={String(table.getState().pagination.pageSize)} onValueChange={v => table.setPageSize(Number(v))}>
                  <SelectTrigger className="h-7 text-[10px] w-[80px] bg-background border-slate-200"><SelectValue /></SelectTrigger>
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
      </div>
    );
  };

  const renderMyRecords = () => {
    const todayRec = myRecords.find((r: any) => r.check_in_time && isToday(parseISO(r.check_in_time)));
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="shadow-sm border-slate-200/60"><CardContent className="pt-5"><div className="flex items-start justify-between"><div><p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Check-in</p><p className="mt-1 text-2xl font-bold">{todayRec?.check_in_time ? format(parseISO(todayRec.check_in_time), 'HH:mm') : '—'}</p></div><CheckCircle2 className="size-5 text-emerald-500 mt-0.5" /></div>{todayRec?.check_in_status && <div className="mt-2"><StatusBadge status={todayRec.check_in_status} /></div>}</CardContent></Card>
          <Card className="shadow-sm border-slate-200/60"><CardContent className="pt-5"><div className="flex items-start justify-between"><div><p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Check-out</p><p className="mt-1 text-2xl font-bold">{todayRec?.check_out_time ? format(parseISO(todayRec.check_out_time), 'HH:mm') : '—'}</p></div><XCircle className="size-5 text-slate-300 mt-0.5" /></div></CardContent></Card>
          <Card className="shadow-sm border-slate-200/60"><CardContent className="pt-5"><div className="flex items-start justify-between"><div><p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Date</p><p className="mt-1 text-2xl font-bold">{format(new Date(), 'EEE d MMM')}</p></div><Clock className="size-5 text-indigo-500 mt-0.5" /></div></CardContent></Card>
        </div>
        <Card className="shadow-sm border-slate-200/60">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Attendance History</h3>
            <Badge variant="outline" className="text-[10px]">{myRecords.length} records</Badge>
          </div>
          <CardContent className="p-0">
            {myLoading ? (
              <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>
            ) : myRecords.length === 0 ? (
              <div className="py-12 text-center"><EmptyState title="No history" description="Your attendance logs will appear here." icon={<Clock className="size-8 opacity-10" />} /></div>
            ) : (
              <div className="divide-y divide-slate-100">
                {[...myRecords].reverse().slice(0, 15).map((rec: any) => (
                  <div key={String(rec.id)} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="flex size-9 items-center justify-center rounded-full bg-slate-50"><Calendar className="size-4 text-slate-400" /></div>
                      <div>
                        <p className="text-sm font-medium">{rec.check_in_time ? format(parseISO(rec.check_in_time), 'EEE, d MMM yyyy') : 'Unknown date'}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-muted-foreground font-medium">In: {rec.check_in_time ? format(parseISO(rec.check_in_time), 'HH:mm') : '—'}</span>
                          {rec.check_out_time && <><span className="text-slate-300">•</span><span className="text-[11px] text-muted-foreground font-medium">Out: {format(parseISO(rec.check_out_time), 'HH:mm')}</span></>}
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={rec.check_in_status} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Attendance" description="Real-time monitoring and reporting for team clock-ins." />

      {canManageTeam ? (
        <Tabs defaultValue="team" className="w-full">
          <TabsList className="mb-6 p-1 bg-slate-100 rounded-xl h-11">
            <TabsTrigger value="team" className="rounded-lg h-9 px-6 data-[state=active]:shadow-sm">Team Records</TabsTrigger>
            <TabsTrigger value="me" className="rounded-lg h-9 px-6 data-[state=active]:shadow-sm">My Records</TabsTrigger>
          </TabsList>
          <TabsContent value="team" className="focus-visible:outline-none">{renderTeamView()}</TabsContent>
          <TabsContent value="me" className="focus-visible:outline-none">{renderMyRecords()}</TabsContent>
        </Tabs>
      ) : (
        renderMyRecords()
      )}

      {/* Manual Entry Form */}
      <FormSheet
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={editingId ? 'Edit Attendance Record' : 'Manual Entry'}
        description="Manually record clock times for a worker."
        onSave={handleSave}
        saving={saving}
        saveLabel={editingId ? 'Save Changes' : 'Record Attendance'}
      >
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Worker <span className="text-destructive">*</span></Label>
            <Select value={formState.userId} onValueChange={(v) => v !== null && setFormState({ ...formState, userId: v })} disabled={!!editingId}>
              <SelectTrigger className="h-10"><SelectValue placeholder="Select worker..." /></SelectTrigger>
              <SelectContent>
                {workers.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date <span className="text-destructive">*</span></Label>
            <Input type="date" value={formState.date} onChange={(e) => setFormState({ ...formState, date: e.target.value })} className="h-10" required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Check-in Time <span className="text-destructive">*</span></Label>
              <Input type="time" value={formState.checkInTime} onChange={(e) => setFormState({ ...formState, checkInTime: e.target.value })} className="h-10" required />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Check-out Time</Label>
              <Input type="time" value={formState.checkOutTime} onChange={(e) => setFormState({ ...formState, checkOutTime: e.target.value })} className="h-10" />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</Label>
            <Select value={formState.checkInStatus} onValueChange={(v) => v !== null && setFormState({ ...formState, checkInStatus: v })}>
              <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="present">Present (On time)</SelectItem>
                <SelectItem value="late">Late</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-lg">
            <p className="text-xs text-indigo-600 leading-relaxed font-medium">
              Manual entries will be logged as admin-initiated. The worker will be able to see this record in their "My Records" tab.
            </p>
          </div>
        </div>
      </FormSheet>

      <ConfirmDialog
        open={!!deletingId}
        onOpenChange={(open) => { if (!open) setDeletingId(null); }}
        title="Delete Attendance Record"
        description="This will permanently remove this record from the worker's history. This action cannot be undone."
        onConfirm={handleDelete}
        destructive
        confirmLabel="Permanently Delete"
        loading={deleteLoading}
      />
    </div>
  );
}
