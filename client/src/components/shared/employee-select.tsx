/**
 * EmployeeSelect — Reusable server-search employee combobox
 *
 * Features:
 *  - Searches /api/auth/team-users with debounced input (300ms)
 *  - Shows avatar + name + role badge in dropdown
 *  - Displays selected employee pill with avatar in the trigger
 *  - Keyboard accessible (↑/↓/Enter/Escape)
 *  - Zero external popover dependency — uses a native positioned div
 *  - Fully typed; accept any `companyId`-less endpoint too via `searchUrl` override
 *
 * Usage:
 *   <EmployeeSelect
 *     value={assigneeId}
 *     onChange={(id, employee) => setAssigneeId(id)}
 *     placeholder="Select worker…"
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
import { Check, ChevronsUpDown, Loader2, User2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EmployeeOption {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  user_details: {
    systemrole?: string | null;
    profile_photo?: string | null;
  };
}

interface EmployeeSelectProps {
  value?: string | null;
  onChange: (id: string | null, employee: EmployeeOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Optional: pre-supply the initial selected employee to avoid a refetch */
  initialEmployee?: EmployeeOption | null;
  className?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function displayName(e: EmployeeOption): string {
  const name = `${e.first_name ?? ''} ${e.last_name ?? ''}`.trim();
  return name || e.email || 'Unknown';
}

function initials(e: EmployeeOption): string {
  const name = displayName(e);
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-purple-100 text-purple-700 border-purple-200',
  manager: 'bg-blue-100 text-blue-700 border-blue-200',
  supervisor: 'bg-amber-100 text-amber-700 border-amber-200',
  accountant: 'bg-teal-100 text-teal-700 border-teal-200',
  user: 'bg-slate-100 text-slate-600 border-slate-200',
};

function roleColor(role?: string | null) {
  return ROLE_COLORS[role ?? 'user'] ?? ROLE_COLORS.user;
}

// ─── Debounce hook ────────────────────────────────────────────────────────────

function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function EmployeeSelect({
  value,
  onChange,
  placeholder = 'Search and select worker…',
  disabled = false,
  initialEmployee,
  className,
}: EmployeeSelectProps) {
  const { api } = useAuth();
  const { userId } = useCompany();
  const inputId = useId();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);

  const [results, setResults] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<EmployeeOption | null>(initialEmployee ?? null);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // ─── Fetch when query changes ────────────────────────────────────────────

  useEffect(() => {
    if (!open) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    const url = debouncedQuery
      ? `/api/auth/team-users?take=20&q=${encodeURIComponent(debouncedQuery)}`
      : `/api/auth/team-users?take=20`;

    api
      .get(url)
      .then((res) => {
        if (controller.signal.aborted) return;
        const rows = (res as any)?.data ?? [];
        setResults(Array.isArray(rows) ? rows : []);
        setActiveIndex(0);
      })
      .catch(() => {
        if (!controller.signal.aborted) setResults([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQuery, open, api]);

  // ─── If value is provided externally with no selected, fetch the employee ─

  useEffect(() => {
    if (value && !selected) {
      api
        .get(`/api/auth/team-users/${value}`)
        .then((res) => {
          const d = (res as any)?.data;
          if (d) setSelected(d);
        })
        .catch(() => {});
    }
    if (!value) setSelected(null);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Click outside to close ──────────────────────────────────────────────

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
    (emp: EmployeeOption) => {
      setSelected(emp);
      onChange(emp.id, emp);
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
        setActiveIndex((i) => Math.min(i + 1, results.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (results[activeIndex]) handleSelect(results[activeIndex]);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    },
    [results, activeIndex, handleSelect],
  );

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const item = listRef.current.querySelector(`[data-index="${activeIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // ─── Render ──────────────────────────────────────────────────────────────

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
          open && '',
        )}
      >
        {selected ? (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <Avatar className="size-5 shrink-0">
              <AvatarImage src={selected.user_details?.profile_photo ?? undefined} />
              <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                {initials(selected)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate font-medium">
              {displayName(selected)} {selected.id === String(userId) && <span className="text-muted-foreground text-xs font-normal ml-0.5">(you)</span>}
            </span>
            {selected.user_details?.systemrole && (
              <Badge
                variant="outline"
                className={cn(
                  'ml-auto shrink-0 px-1.5 py-0 text-[10px] capitalize h-4 border',
                  roleColor(selected.user_details.systemrole),
                )}
              >
                {selected.user_details.systemrole}
              </Badge>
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
            'absolute left-0 top-full z-50 mt-1.5 w-full rounded-3xl border bg-popover shadow-xl',
            'animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-100',
          )}
        >
          {/* Search input */}
          <div className="flex items-center gap-2 border-b px-3 py-2.5">
            <User2 className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a name or email…"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label="Search employees"
              autoComplete="off"
            />
            {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
          </div>

          {/* Results list */}
          <ul
            ref={listRef}
            role="listbox"
            aria-label="Employee results"
            className="max-h-56 overflow-y-auto p-1"
          >
            {!loading && results.length === 0 && (
              <li className="py-6 text-center text-sm text-muted-foreground">
                {query ? `No employees found for "${query}"` : 'No employees found'}
              </li>
            )}

            {results.map((emp, i) => {
              const isActive = i === activeIndex;
              const isSelected = emp.id === value;

              return (
                <li
                  key={emp.id}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelect(emp)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors select-none',
                    isActive && 'bg-accent text-accent-foreground',
                    isSelected && !isActive && 'bg-primary/5 text-primary',
                  )}
                >
                  <Avatar className="size-7 shrink-0">
                    <AvatarImage src={emp.user_details?.profile_photo ?? undefined} />
                    <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-medium">
                      {initials(emp)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-tight">
                      {displayName(emp)} {emp.id === String(userId) && <span className="text-muted-foreground text-xs font-normal ml-0.5">(you)</span>}
                    </p>
                    {emp.email && (
                      <p className="truncate text-[11px] text-muted-foreground leading-tight mt-0.5">
                        {emp.email}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {emp.user_details?.systemrole && (
                      <Badge
                        variant="outline"
                        className={cn(
                          'px-1.5 py-0 text-[10px] capitalize h-4 border',
                          roleColor(emp.user_details.systemrole),
                        )}
                      >
                        {emp.user_details.systemrole}
                      </Badge>
                    )}
                    {isSelected && <Check className="size-3.5 text-primary" />}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Footer hint */}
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
