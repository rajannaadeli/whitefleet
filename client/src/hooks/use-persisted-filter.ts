import { useState, useCallback } from 'react';

/**
 * usePersistedFilter — stores filter state in sessionStorage so filters
 * survive page navigation within a session but reset on new sessions.
 *
 * Usage:
 *   const [status, setStatus] = usePersistedFilter('tasks_status', 'all');
 *   const [dept, setDept] = usePersistedFilter('tasks_dept', '');
 *
 * Keys are automatically namespaced with 'wf_filter_' prefix.
 */
export function usePersistedFilter<T>(
  key: string,
  defaultValue: T,
): [T, (value: T) => void, () => void] {
  const storageKey = `wf_filter_${key}`;

  const [value, setValue] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      return stored !== null ? (JSON.parse(stored) as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  const set = useCallback(
    (newValue: T) => {
      setValue(newValue);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(newValue));
      } catch {}
    },
    [storageKey],
  );

  const reset = useCallback(() => {
    setValue(defaultValue);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey, defaultValue]);

  return [value, set, reset];
}

/**
 * usePersistedFilters — manages a group of related filters together.
 * Returns helpers to check if any filter is active and reset all at once.
 *
 * Usage:
 *   const { filters, setFilter, resetAll, hasActiveFilters } = usePersistedFilters('tasks', {
 *     status: 'all',
 *     department: '',
 *     search: '',
 *   });
 */
export function usePersistedFilters<T extends Record<string, string>>(
  namespace: string,
  defaults: T,
): {
  filters: T;
  setFilter: (key: keyof T, value: string) => void;
  resetAll: () => void;
  hasActiveFilters: boolean;
} {
  const storageKey = `wf_filters_${namespace}`;

  const [filters, setFilters] = useState<T>(() => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      return stored !== null ? { ...defaults, ...(JSON.parse(stored) as Partial<T>) } : defaults;
    } catch {
      return defaults;
    }
  });

  const setFilter = useCallback(
    (key: keyof T, value: string) => {
      setFilters((prev) => {
        const next = { ...prev, [key]: value };
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [storageKey],
  );

  const resetAll = useCallback(() => {
    setFilters(defaults);
    try {
      sessionStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey, defaults]);

  const hasActiveFilters = Object.keys(defaults).some(
    (key) => filters[key as keyof T] !== defaults[key as keyof T],
  );

  return { filters, setFilter, resetAll, hasActiveFilters };
}
