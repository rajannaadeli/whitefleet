import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
} from '@tanstack/react-table';
import {
  Users, Search, ChevronUp, ChevronDown, ChevronsUpDown,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Eye, Filter, X,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/shared/page-header';
import { ROUTES } from '@/lib/constants';

// ─── Types ────────────────────────────────────────────────────────────────────

interface CompanyUser {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  profilePhoto: string | null;
  role: string;
  status: string;
  details: string;
  jobType: string;
  createdAt: string;
  groupCount: number;
  roleCount: number;
  membershipStatus: string;
  isAdmin: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';
}

const STATUS_CONFIG: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  inactive: { label: 'Inactive', cls: 'bg-slate-50 text-slate-500 border-slate-200' },
  pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  invited: { label: 'Invited', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  released: { label: 'Released', cls: 'bg-rose-50 text-rose-600 border-rose-200' },
};

function StatusPill({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status?.toLowerCase()] ?? STATUS_CONFIG.inactive;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cfg.cls}`}>
      <span className="mr-1 size-1.5 rounded-full bg-current opacity-70" />
      {cfg.label}
    </span>
  );
}

const ROLE_CONFIG: Record<string, { label: string; cls: string }> = {
  admin: { label: 'Admin', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  supervisor: { label: 'Supervisor', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  accountant: { label: 'Accountant', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  employee: { label: 'Employee', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
};

function RolePill({ role }: { role: string }) {
  const key = role?.toLowerCase();
  const cfg = ROLE_CONFIG[key] ?? { label: role || '—', cls: 'bg-muted text-muted-foreground border-border' };
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

// ─── Sort Icon ────────────────────────────────────────────────────────────────

function SortIcon({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (direction === 'asc') return <ChevronUp className="ml-1 size-3.5 text-primary" />;
  if (direction === 'desc') return <ChevronDown className="ml-1 size-3.5 text-primary" />;
  return <ChevronsUpDown className="ml-1 size-3.5 opacity-30" />;
}

// ─── Table Skeleton ───────────────────────────────────────────────────────────

function TableSkeleton() {
  return (
    <div className="space-y-1">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3 border-b">
          <Skeleton className="size-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-md" />
          <Skeleton className="h-5 w-12 rounded-full" />
          <Skeleton className="h-7 w-16 rounded-md" />
        </div>
      ))}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function AllEmployeesPage() {
  const { api } = useAuth();
  const { companyId, userId } = useCompany();
  const navigate = useNavigate();

  // TanStack Table state
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [globalFilter, setGlobalFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  // Data fetching
  const { data: rawData, loading } = useApiQuery<CompanyUser[]>(
    api,
    companyId ? `/api/resource-center/users?companyId=${companyId}` : null,
  );

  const allUsers: CompanyUser[] = useMemo(() =>
    Array.isArray(rawData) ? rawData : [],
    [rawData]);

  // Stats
  const stats = useMemo(() => ({
    total: allUsers.filter(u => u.membershipStatus !== 'released').length,
    active: allUsers.filter(u => u.membershipStatus === 'active' || u.status === 'active').length,
    admins: allUsers.filter(u => u.isAdmin || u.role?.toLowerCase() === 'admin').length,
    supervisors: allUsers.filter(u => u.role?.toLowerCase() === 'supervisor' || u.role?.toLowerCase() === 'manager').length,
  }), [allUsers]);

  // Filtered data (status + role pre-filters before passing to table)
  const filteredData = useMemo(() => {
    let data = allUsers;
    if (statusFilter !== 'all') {
      data = data.filter(u => {
        const s = (u.membershipStatus || u.status || '').toLowerCase();
        return s === statusFilter;
      });
    }
    if (roleFilter !== 'all') {
      const roleKey = roleFilter.toLowerCase();
      data = data.filter(u => {
        const r = (u.role || '').toLowerCase();
        if (roleKey === 'admin') return u.isAdmin || r === 'admin';
        if (roleKey === 'supervisor') return r === 'supervisor' || r === 'manager';
        if (roleKey === 'employee') return r === 'employee' || r === 'user';
        return r === roleKey;
      });
    }
    return data;
  }, [allUsers, statusFilter, roleFilter]);

  // Column definitions
  const columns: ColumnDef<CompanyUser>[] = useMemo(() => [
    {
      id: 'employee',
      accessorFn: (row) => `${row.name} ${row.email}`,
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Employee
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const u = row.original;
        return (
          <div className="flex items-center gap-3 min-w-0">
            <Avatar className="size-9 shrink-0">
              <AvatarImage src={u.profilePhoto ?? undefined} />
              <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">
                {getInitials(u.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium leading-tight">
                {u.name || '—'} {u.id === String(userId) && <span className="text-muted-foreground text-xs font-normal ml-0.5">(you)</span>}
              </p>
              <p className="truncate text-xs text-muted-foreground">{u.email || '—'}</p>
            </div>
          </div>
        );
      },
      enableSorting: true,
      minSize: 200,
    },
    {
      accessorKey: 'phone',
      header: () => (
        <span className="text-xs font-medium text-muted-foreground">Phone</span>
      ),
      cell: ({ getValue }) => (
        <span className="text-sm text-muted-foreground">{(getValue() as string) || '—'}</span>
      ),
      enableSorting: false,
    },
    {
      accessorKey: 'role',
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Role
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ row }) => {
        const u = row.original;
        const role = u.isAdmin ? 'admin' : (u.role || 'employee');
        const roleKey = role.toLowerCase() === 'user' ? 'employee' : role.toLowerCase() === 'manager' ? 'supervisor' : role.toLowerCase();
        return <RolePill role={roleKey} />;
      },
      enableSorting: true,
    },
    {
      id: 'status',
      accessorFn: (row) => row.membershipStatus || row.status || 'inactive',
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Status
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => <StatusPill status={getValue() as string} />,
      enableSorting: true,
    },
    {
      accessorKey: 'groupCount',
      header: () => (
        <span className="text-xs font-medium text-muted-foreground">Departments</span>
      ),
      cell: ({ getValue }) => {
        const count = getValue() as number;
        return (
          <span className={`text-sm ${count > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
            {count > 0 ? count : '—'}
          </span>
        );
      },
      enableSorting: true,
    },
    {
      accessorKey: 'createdAt',
      header: ({ column }) => (
        <button
          className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        >
          Joined
          <SortIcon direction={column.getIsSorted()} />
        </button>
      ),
      cell: ({ getValue }) => (
        <span className="text-xs text-muted-foreground whitespace-nowrap">{(getValue() as string) || '—'}</span>
      ),
      enableSorting: true,
    },
    {
      id: 'actions',
      header: () => null,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              navigate(ROUTES.employeeDetail(row.original.id));
            }}
          >
            <Eye className="size-3.5" />
            View
          </Button>
        </div>
      ),
      enableSorting: false,
    },
  ], [navigate]);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      globalFilter,
    },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
    globalFilterFn: 'includesString',
  });

  const hasActiveFilters = statusFilter !== 'all' || roleFilter !== 'all' || globalFilter !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="All Employees"
        description={loading ? 'Loading…' : `${stats.total} total · ${stats.active} active · ${stats.admins} admin${stats.admins !== 1 ? 's' : ''}`}
      />

      {/* Stats Strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5">
        {[
          { label: 'Total', value: stats.total, color: 'text-foreground' },
          { label: 'Active', value: stats.active, color: 'text-emerald-600' },
          { label: 'Admins', value: stats.admins, color: 'text-violet-600' },
          { label: 'Supervisors', value: stats.supervisors, color: 'text-indigo-600' },
        ].map(({ label, value, color }) => (
          <div key={label} className="flex items-baseline gap-1.5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={`text-sm font-semibold tabular-nums ${color}`}>
              {loading ? <Skeleton className="h-4 w-6 inline-block" /> : value}
            </span>
          </div>
        ))}
      </div>

      {/* Table Card */}
      <div className="rounded-xl border bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 px-4 py-3 border-b bg-muted/20">
          {/* Search */}
          <div className="relative flex-1 min-w-0 w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search by name or email…"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="pl-8 h-8 text-sm bg-background"
            />
            {globalFilter && (
              <button
                onClick={() => setGlobalFilter('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v || '')}>
              <SelectTrigger className="h-8 text-xs w-[120px] bg-background">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="invited">Invited</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="released">Released</SelectItem>
              </SelectContent>
            </Select>

            <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v || '')}>
              <SelectTrigger className="h-8 text-xs w-[120px] bg-background">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="supervisor">Supervisor</SelectItem>
                <SelectItem value="accountant">Accountant</SelectItem>
                <SelectItem value="employee">Employee</SelectItem>
              </SelectContent>
            </Select>

            {/* Column Visibility */}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 bg-background" />}>
                <Filter className="size-3.5" />
                Columns
              </DropdownMenuTrigger>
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
                        {col.id === 'employee' ? 'Employee' :
                         col.id === 'status' ? 'Status' :
                         col.id === 'actions' ? 'Actions' :
                         col.id}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Clear filters */}
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setGlobalFilter('');
                  setStatusFilter('all');
                  setRoleFilter('all');
                }}
              >
                <X className="size-3.5" />
                Clear
              </Button>
            )}
          </div>

          {/* Right-side: result count */}
          <div className="hidden sm:flex items-center text-xs text-muted-foreground ml-auto whitespace-nowrap">
            {table.getFilteredRowModel().rows.length} of {allUsers.length} employees
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id} className="hover:bg-transparent border-b bg-muted/10">
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className="h-10 px-4 first:pl-4">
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
                <TableRow>
                  <TableCell colSpan={columns.length} className="p-0">
                    <TableSkeleton />
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                        <Users className="size-6 text-muted-foreground" />
                      </div>
                      <p className="font-medium text-sm">
                        {hasActiveFilters ? 'No employees match your filters' : 'No employees found'}
                      </p>
                      <p className="text-xs text-muted-foreground max-w-xs">
                        {hasActiveFilters
                          ? 'Try adjusting or clearing your filters.'
                          : 'Employees who join your company will appear here.'}
                      </p>
                      {hasActiveFilters && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-1 text-xs"
                          onClick={() => {
                            setGlobalFilter('');
                            setStatusFilter('all');
                            setRoleFilter('all');
                          }}
                        >
                          Clear filters
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer hover:bg-muted/40 transition-colors border-b last:border-0"
                    onClick={() => navigate(ROUTES.employeeDetail(row.original.id))}
                  >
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
    </div>
  );
}
