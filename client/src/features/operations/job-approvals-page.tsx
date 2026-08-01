import { useState, useMemo } from 'react';
import {
  ShieldCheck, CheckCircle2, XCircle, Clock,
  Flag,  Loader2, ChevronUp, ChevronDown, ChevronsUpDown,
  Search, X, Filter, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { invalidateCache } from '@/lib/api-cache';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { TaskDetailDrawer } from './task-detail-drawer';
import { useDepartmentScope } from '@/hooks/use-department-scope';
import { DepartmentFilter } from '@/components/shared/department-filter';

import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
  type VisibilityState,
  type RowSelectionState,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import type { TaskInstance } from '@/types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PRIORITY_CONFIG: Record<string, { label: string; cls: string }> = {
  urgent: { label: 'Urgent', cls: 'bg-red-100 text-red-700 border-red-200' },
  high:   { label: 'High',   cls: 'bg-orange-100 text-orange-700 border-orange-200' },
  medium: { label: 'Medium', cls: 'bg-amber-100 text-amber-700 border-amber-200' },
  low:    { label: 'Low',    cls: 'bg-green-100 text-green-700 border-green-200' },
};

function PriorityBadge({ priority }: { priority?: string | null }) {
  const cfg = PRIORITY_CONFIG[(priority ?? 'medium').toLowerCase()] ?? PRIORITY_CONFIG.medium;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${cfg.cls}`}>
      <Flag className="size-2.5" />{cfg.label}
    </span>
  );
}

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function JobApprovalsPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const deptScope = useDepartmentScope();
  const cacheKey = `/api/resource-center/tasks/instances/all?companyId=${companyId}${deptScope.deptQueryParam}`;

  const { data, loading, refetch } = useApiQuery<TaskInstance[]>(api, cacheKey);
  const allTasks: TaskInstance[] = Array.isArray(data) ? data : [];

  // TanStack Table state
  const [sorting, setSorting] = useState<SortingState>([{ id: 'dueDate', desc: true }]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  
  const [statusFilter, setStatusFilter] = useState('completed'); // Default to awaiting approval
  const [searchQ, setSearchQ] = useState('');

  const [bulkApproving, setBulkApproving] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const selectedTask = useMemo(() => 
    allTasks.find(t => t.id === selectedTaskId) || null,
  [allTasks, selectedTaskId]);

  // Filter Data
  const filteredData = useMemo(() => {
    let result = allTasks;
    if (statusFilter !== 'all') {
      result = result.filter(t => t.status === statusFilter);
    }
    if (searchQ) {
      const q = searchQ.toLowerCase();
      result = result.filter(t => 
        (t.name || '').toLowerCase().includes(q) ||
        (t.assignees[0]?.name || '').toLowerCase().includes(q)
      );
    }
    return result;
  }, [allTasks, statusFilter, searchQ]);

  const patchStatus = async (taskId: string, status: string) => {
    return api.patch(
      `/api/resource-center/tasks/instances/${taskId}?companyId=${companyId}`,
      { status },
    );
  };



  const handleBulkApprove = async (selectedIds: string[]) => {
    if (selectedIds.length === 0) { toast.error('No tasks selected'); return; }
    setBulkApproving(true);
    let successCount = 0;
    await Promise.all(
      selectedIds.map(async (id) => {
        const result = await patchStatus(id, 'verified');
        if (result.ok) successCount++;
      }),
    );
    setBulkApproving(false);
    toast.success(`${successCount} task${successCount !== 1 ? 's' : ''} verified`);
    invalidateCache(cacheKey);
    refetch();
    setRowSelection({});
  };

  // ── TanStack Columns ──
  const columns: ColumnDef<TaskInstance>[] = useMemo(() => [
    {
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected()}
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
          className="translate-y-[2px]"
          disabled={statusFilter !== 'completed'}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label="Select row"
          className="translate-y-[2px]"
          disabled={row.original.status !== 'completed'}
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      id: 'task',
      accessorFn: (row) => row.name,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Task
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const task = row.original;
        return (
          <div className="flex flex-col min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium truncate">{task.name || 'Untitled task'}</p>
              <PriorityBadge priority={task.priority} />
            </div>
            <p className="text-xs text-muted-foreground/70 mt-0.5">{task.templateName}</p>
          </div>
        );
      },
    },
    {
      id: 'assignee',
      accessorFn: (row) => row.assignees[0]?.name,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Assignee
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const assignee = row.original.assignees[0];
        const initials = assignee?.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() ?? '?';
        return (
          <div className="flex items-center gap-2">
            <Avatar className="size-7 shrink-0">
              <AvatarImage src={assignee?.profilePhoto ?? undefined} />
              <AvatarFallback className="text-[10px] bg-primary/10 text-primary">{initials}</AvatarFallback>
            </Avatar>
            <span className="text-xs text-muted-foreground">{assignee?.name ?? 'Unassigned'}</span>
          </div>
        );
      },
    },
    {
      id: 'dueDate',
      accessorFn: (row) => row.dueDate,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Due Date
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const d = row.original.dueDate;
        if (!d) return <span className="text-xs text-muted-foreground">—</span>;
        return (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3" />
            {format(new Date(d), 'd MMM yyyy')}
          </span>
        );
      },
    },
    {
      id: 'status',
      accessorFn: (row) => row.status,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => {
        const status = getValue() as string;
        if (status === 'completed') return <Badge variant="outline" className="text-xs text-amber-700 border-amber-200 bg-amber-50">Awaiting Approval</Badge>;
        if (status === 'verified') return <Badge variant="outline" className="text-xs text-emerald-700 border-emerald-200 bg-emerald-50">Verified</Badge>;
        if (status === 'rejected') return <Badge variant="outline" className="text-xs text-rose-700 border-rose-200 bg-rose-50">Rejected</Badge>;
        return <span className="text-xs capitalize">{status}</span>;
      },
    },
    {
      id: 'actions',
      header: () => null,
      cell: ({ row }) => {
        const task = row.original;
        
        if (task.status !== 'completed') {
          return null;
        }
        
        return (
          <div className="flex items-center justify-end shrink-0">
            <Button
              size="sm"
              className="h-8 gap-1.5"
              variant="outline"
              onClick={() => setSelectedTaskId(task.id)}
            >
              <ShieldCheck className="size-3.5" /> Review
            </Button>
          </div>
        );
      },
    },
  ], [statusFilter]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const selectedRows = table.getFilteredSelectedRowModel().rows;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Approvals"
        description="Review completed tasks and verify or reject worker submissions."
      />

      {/* Stats */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Awaiting Approval', value: allTasks.filter((t) => t.status === 'completed').length, icon: <Clock className="size-3.5 text-amber-600" />, bg: 'bg-amber-50' },
          { label: 'Verified', value: allTasks.filter((t) => t.status === 'verified').length, icon: <CheckCircle2 className="size-3.5 text-emerald-600" />, bg: 'bg-emerald-50' },
          { label: 'Rejected', value: allTasks.filter((t) => t.status === 'rejected').length, icon: <XCircle className="size-3.5 text-red-600" />, bg: 'bg-red-50' },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2">
            <div className={`flex size-6 shrink-0 items-center justify-center rounded ${s.bg}`}>{s.icon}</div>
            <span className="text-xs text-muted-foreground">{s.label}</span>
            <span className="text-sm font-semibold tabular-nums">{s.value}</span>
          </div>
        ))}
      </div>

      {/* Table Container */}
      <div className="rounded-xl border bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
          {/* Search */}
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search tasks or assignees…"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              className="pl-8 h-8 text-sm bg-background"
            />
            {searchQ && (
              <button
                onClick={() => setSearchQ('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <DepartmentFilter
              departments={deptScope.departments}
              value={deptScope.selectedDeptId}
              onChange={deptScope.setSelectedDeptId}
              show={deptScope.showDeptFilter}
            />
            <Select value={statusFilter} onValueChange={(v) => {
              setStatusFilter(v || '');
              table.resetRowSelection();
            }}>
              <SelectTrigger className="h-8 text-xs w-[140px] bg-background">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="completed">Awaiting Approval</SelectItem>
                <SelectItem value="verified">Verified</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>

            {/* Column Visibility */}
            <DropdownMenu>
              <DropdownMenuTrigger render={
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 bg-background">
                  <Filter className="size-3.5" />
                  Columns
                </Button>
              } />
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {table
                    .getAllColumns()
                    .filter((col) => col.getCanHide())
                    .map((col) => (
                      <DropdownMenuCheckboxItem
                        key={col.id}
                        className="capitalize text-xs"
                        checked={col.getIsVisible()}
                        onCheckedChange={(v) => col.toggleVisibility(v)}
                      >
                        {col.id === 'dueDate' ? 'Due Date' :
                         col.id}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          
          {/* Bulk Verify Button */}
          {selectedRows.length > 0 && statusFilter === 'completed' && (
             <Button
               size="sm"
               className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 ml-auto"
               onClick={() => handleBulkApprove(selectedRows.map(r => r.original.id))}
               disabled={bulkApproving}
             >
               {bulkApproving ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
               Verify {selectedRows.length} Task{selectedRows.length !== 1 ? 's' : ''}
             </Button>
          )}

          {/* Right-side: result count */}
          {selectedRows.length === 0 && (
            <div className="hidden sm:flex items-center text-xs text-muted-foreground ml-auto whitespace-nowrap">
              {table.getFilteredRowModel().rows.length} of {allTasks.length} jobs
            </div>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent border-b bg-muted/10">
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className={`h-10 px-4 first:pl-4 ${header.id === 'select' ? 'w-[40px]' : ''}`}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>

            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={columns.length} className="px-4 py-3">
                      <div className="flex items-center gap-4">
                        <Skeleton className="h-4 w-4" />
                        <div className="space-y-2 flex-1">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-24" />
                        </div>
                        <Skeleton className="size-8 rounded-full" />
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-6 w-20" />
                        <Skeleton className="h-8 w-16" />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center">
                    <EmptyState
                      icon={<ShieldCheck className="size-6" />}
                      title={searchQ || statusFilter !== 'all' ? 'No matches found' : 'No tasks awaiting approval'}
                      description={searchQ || statusFilter !== 'all' ? 'Try adjusting your filters.' : "When workers mark tasks as complete, they'll appear here for your review."}
                    />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                    className="hover:bg-muted/40 transition-colors border-b last:border-0 cursor-pointer"
                    onClick={() => setSelectedTaskId(row.original.id)}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className="px-4 py-3" onClick={(e) => {
                        // Prevent opening drawer if clicking on the checkbox or action buttons
                        if (cell.column.id === 'select' || cell.column.id === 'actions') e.stopPropagation();
                      }}>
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
              <p className="text-xs text-muted-foreground">
                Page <span className="font-medium text-foreground">{table.getState().pagination.pageIndex + 1}</span> of{' '}
                <span className="font-medium text-foreground">{table.getPageCount()}</span>
              </p>
              <Select
                value={String(table.getState().pagination.pageSize)}
                onValueChange={(v) => table.setPageSize(Number(v))}
              >
                <SelectTrigger className="h-7 text-xs w-[80px] bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 15, 25, 50].map((size) => (
                    <SelectItem key={size} value={String(size)} className="text-xs">
                      {size} rows
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronsLeft className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
              >
                <ChevronRight className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                <ChevronsRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>


      <TaskDetailDrawer
        task={selectedTask}
        cacheKey={cacheKey}
        onClose={() => setSelectedTaskId(null)}
        onRefetch={() => {
          invalidateCache(cacheKey);
          refetch();
        }}
      />
    </div>
  );
}
