/**
 * DesignationSelect — Reusable server-search designation (role) combobox
 *
 * Features:
 *  - Fetches company designations from /api/resource-center/roles?companyId=...
 *  - Client-side instant filtering (designation list is usually small, <100 items)
 *  - Debounce input (200ms) + abort controller
 *  - Shows designation name + status badge + description
 *  - Fully keyboard accessible (↑↓/Enter/Escape)
 *  - Controlled via value/onChange — works as a drop-in for any form
 *
 * Usage:
 *   <DesignationSelect
 *     companyId={companyId}
 *     value={designationId}
 *     onChange={(id, designation) => setDesignationId(id)}
 *     placeholder="Select designation…"
 *   />
 */

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useId,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronsUpDown, Loader2, Briefcase, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { Badge } from '@/components/ui/badge';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DesignationOption {
  id: string;
  name: string;
  details: string;
  status: string | null;
  assignments: number;
}

interface DesignationSelectProps {
  companyId: string;
  value?: string | null;
  onChange: (id: string | null, designation: DesignationOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Only show active designations */
  activeOnly?: boolean;
  /** Filter to designations with this system_role (e.g. 'worker', 'staff', 'admin'). Omit for all. */
  systemRole?: string;
  className?: string;
}

// ─── Debounce hook ────────────────────────────────────────────────────────────

function useDebounce<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// ─── Status helpers ───────────────────────────────────────────────────────────

function statusLabel(s: string | null) {
  if (s === 'start') return 'Active';
  if (s === 'pause') return 'Paused';
  return 'Inactive';
}

function statusCls(s: string | null) {
  if (s === 'start') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  if (s === 'pause') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-500 border-slate-200';
}

// ─── Component ────────────────────────────────────────────────────────────────

export function DesignationSelect({
  companyId,
  value,
  onChange,
  placeholder = 'Select designation…',
  disabled = false,
  activeOnly = true,
  systemRole,
  className,
}: DesignationSelectProps) {
  const { api } = useAuth();
  const inputId = useId();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 200);

  const [allDesignations, setAllDesignations] = useState<DesignationOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<DesignationOption | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fetched, setFetched] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // ─── Fetch designations once when opened ──────────────────────────────────

  useEffect(() => {
    if (!open || fetched) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    const roleUrl = `/api/resource-center/roles?companyId=${encodeURIComponent(companyId)}${systemRole ? `&systemRole=${encodeURIComponent(systemRole)}` : ''}`;
    api
      .get(roleUrl)
      .then((res) => {
        if (controller.signal.aborted) return;
        const rows: DesignationOption[] = Array.isArray((res as any)?.data)
          ? (res as any).data
          : [];
        setAllDesignations(rows);
        setFetched(true);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAllDesignations([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, fetched, api, companyId]);

  // ─── Re-fetch if company or role filter changes ───────────────────────────

  useEffect(() => {
    setFetched(false);
    setAllDesignations([]);
  }, [companyId, systemRole]);

  // ─── If value is provided externally with no selected, resolve it ─────────

  useEffect(() => {
    if (value && !selected && allDesignations.length > 0) {
      const match = allDesignations.find((d) => d.id === value);
      if (match) setSelected(match);
    }
    if (!value) setSelected(null);
  }, [value, allDesignations, selected]);

  // ─── Filtered list ────────────────────────────────────────────────────────

  const filtered = allDesignations.filter((d) => {
    if (activeOnly && d.status !== 'start') return false;
    if (!debouncedQuery) return true;
    return d.name.toLowerCase().includes(debouncedQuery.toLowerCase());
  });

  // ─── Click outside ────────────────────────────────────────────────────────

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ─── Handlers ────────────────────────────────────────────────────────────

  const handleOpen = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [disabled]);

  const handleSelect = useCallback(
    (d: DesignationOption) => {
      setSelected(d);
      onChange(d.id, d);
      setOpen(false);
      setQuery('');
    },
    [onChange],
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setSelected(null);
      onChange(null, null);
    },
    [onChange],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[activeIndex]) handleSelect(filtered[activeIndex]);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    },
    [filtered, activeIndex, handleSelect],
  );

  // ─── Scroll active into view ──────────────────────────────────────────────

  useEffect(() => {
    if (!listRef.current) return;
    const item = listRef.current.querySelector(`[data-index="${activeIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // Reset active index when filter changes
  useEffect(() => {
    setActiveIndex(0);
  }, [debouncedQuery]);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {/* Trigger */}
      <button
        type="button"
        id={inputId}
        onClick={handleOpen}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-3xl border border-input bg-background px-3 py-2 text-sm ring-offset-background transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-primary',
        )}
      >
        {selected ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Briefcase className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{selected.name}</span>
            {selected.assignments > 0 && (
              <span className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums">
                {selected.assignments} assigned
              </span>
            )}
          </span>
        ) : (
          <span className="flex-1 text-left text-muted-foreground">{placeholder}</span>
        )}

        <span className="ml-1 flex shrink-0 items-center gap-0.5">
          {selected && !disabled && (
            <span
              role="button"
              aria-label="Clear selection"
              onClick={handleClear}
              className="rounded p-0.5 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="size-3" />
            </span>
          )}
          <ChevronsUpDown className="size-3.5 text-muted-foreground opacity-60" />
        </span>
      </button>

      {/* Dropdown */}
      {open && (
        <div
          role="dialog"
          className={cn(
            'absolute left-0 top-full z-50 mt-1.5 w-full rounded-xl border bg-popover shadow-xl',
            'animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-100',
          )}
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b px-3 py-2.5">
            <Briefcase className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Filter designations…"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label="Filter designations"
              autoComplete="off"
            />
            {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
          </div>

          {/* List */}
          <ul
            ref={listRef}
            role="listbox"
            aria-label="Designation options"
            className="max-h-52 overflow-y-auto p-1"
          >
            {!loading && filtered.length === 0 && (
              <li className="py-6 text-center text-sm text-muted-foreground">
                {query
                  ? `No designations match "${query}"`
                  : allDesignations.length === 0
                    ? 'No designations found. Create one in Designations.'
                    : 'No active designations available.'}
              </li>
            )}

            {filtered.map((d, i) => {
              const isActive = i === activeIndex;
              const isSelected = d.id === value;

              return (
                <li
                  key={d.id}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(d)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors select-none',
                    isActive && 'bg-accent text-accent-foreground',
                    isSelected && !isActive && 'bg-primary/5 text-primary',
                  )}
                >
                  <Briefcase className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-tight">{d.name}</p>
                    {d.details && (
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground leading-tight">
                        {d.details}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 mt-0.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        'px-1.5 py-0 text-[10px] h-4 border',
                        statusCls(d.status),
                      )}
                    >
                      {statusLabel(d.status)}
                    </Badge>
                    {isSelected && <Check className="size-3.5 text-primary" />}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Footer */}
          <div className="border-t px-3 py-1.5 text-[10px] text-muted-foreground flex items-center gap-2">
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">↑↓</kbd> navigate ·{' '}
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">↵</kbd> select ·{' '}
            <kbd className="rounded border px-1 py-px font-mono text-[10px]">Esc</kbd> close
          </div>
        </div>
      )}
    </div>
  );
}
