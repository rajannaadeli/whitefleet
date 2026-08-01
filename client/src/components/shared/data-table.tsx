import type { ReactNode } from 'react';
import { useState, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  /**
   * Keys to search against for CLIENT-SIDE filtering.
   * Ignored when `onSearch` is provided.
   */
  searchKeys?: (keyof T)[];
  pageSize?: number;
  emptyState?: ReactNode;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  /**
   * When provided, disables internal client-side filtering and calls this
   * function instead (for server-side search). The caller is responsible
   * for updating `data` in response.
   */
  onSearch?: (query: string) => void;
  /**
   * Total record count for server-side pagination display.
   * When provided, overrides the internal filtered.length count.
   */
  totalCount?: number;
}

/**
 * Standard data table used across all list pages in WhiteFleet.
 *
 * Supports two search modes:
 * 1. Client-side (default) — pass `searchKeys` to filter the `data` prop in-memory.
 * 2. Server-side — pass `onSearch` callback; internal filtering is disabled.
 *
 * For server-paginated data, also pass `totalCount` to show the correct total.
 */
export function DataTable<T>({
  columns,
  data,
  loading,
  searchable,
  searchPlaceholder = 'Search…',
  searchKeys = [],
  pageSize = 20,
  emptyState,
  rowKey,
  onRowClick,
  onSearch,
  totalCount,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const handleSearch = useCallback(
    (value: string) => {
      setQuery(value);
      setPage(0);
      onSearch?.(value);
    },
    [onSearch],
  );

  const safeData = Array.isArray(data) ? data : [];

  // Use internal filtering only when onSearch is NOT provided
  const filtered =
    !onSearch && searchable && query.trim()
      ? safeData.filter((row) =>
          searchKeys.some((k) =>
            String(row[k] ?? '').toLowerCase().includes(query.toLowerCase()),
          ),
        )
      : safeData;

  const displayTotal = totalCount ?? filtered.length;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);

  return (
    <div className="space-y-3">
      {searchable && (
        <div className="relative max-w-xs">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder={searchPlaceholder}
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      )}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col) => (
                <TableHead key={col.key} className={col.className}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((col) => (
                    <TableCell key={col.key} className={col.className}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : paged.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-16 text-center">
                  {emptyState ?? (
                    <p className="text-sm text-muted-foreground">No records found.</p>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              paged.map((row) => (
                <TableRow
                  key={rowKey(row)}
                  className={
                    onRowClick ? 'cursor-pointer hover:bg-muted/50' : 'hover:bg-muted/50'
                  }
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <TableCell key={col.key} className={col.className}>
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {displayTotal} result{displayTotal !== 1 ? 's' : ''}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="px-2">
              {page + 1} / {totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
