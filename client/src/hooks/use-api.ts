import { useEffect, useRef, useState, useCallback } from 'react';
import { toast } from 'sonner';
import type { ApiClient, ApiResult } from '@/lib/api-client';
import { readCache, writeCache, isFresh } from '@/lib/api-cache';

// ─── useApiQuery ──────────────────────────────────────────────────────────────

interface QueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Standard read hook for all GET requests.
 *
 * Implements stale-while-revalidate:
 * - First visit: shows a loading indicator, fetches data, caches it.
 * - Subsequent visits: returns cached data instantly (no skeleton flash),
 *   silently re-fetches in background if the entry is older than 5 minutes.
 * - Forced refetch (via refetch()): always hits the network and updates cache.
 *
 * Pass `null` as path to skip the request (useful for conditional queries).
 */
export function useApiQuery<T>(
  api: ApiClient,
  path: string | null,
): QueryState<T> & { refetch: () => void } {
  // Initialise synchronously from cache so there's zero-delay on repeat visits.
  const cached = path ? readCache<T>(path) : null;
  const [state, setState] = useState<QueryState<T>>({
    data: cached,
    loading: path !== null && cached === null, // only show loader on true cold start
    error: null,
  });
  const [trigger, setTrigger] = useState(0);
  const isForcedRefetch = useRef(false);
  // Track the previous path so we can detect when the caller switches to a different URL.
  const prevPath = useRef<string | null>(path);

  const refetch = useCallback(() => {
    isForcedRefetch.current = true;
    setTrigger((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      prevPath.current = null;
      return;
    }

    const isForced = isForcedRefetch.current;
    isForcedRefetch.current = false;

    // Detect a path switch (e.g. date changed, companyId changed).
    // When the path itself changes we must NOT serve stale data from the old path —
    // clear immediately and show a loading indicator while the new data arrives.
    const pathChanged = prevPath.current !== path;
    prevPath.current = path;

    if (pathChanged) {
      // Show the cached value for the NEW path if available, otherwise clear.
      const newCached = readCache<T>(path);
      setState({ data: newCached, loading: newCached === null, error: null });
      // Always re-fetch when the path changes, regardless of cache freshness.
    } else if (!isForced && isFresh(path) && readCache<T>(path) !== null) {
      // Same path, data still fresh, not a forced refetch — serve from cache.
      setState({ data: readCache<T>(path), loading: false, error: null });
      return;
    } else {
      // Same path but stale/missing — background refresh without clearing visible data.
      const stale = readCache<T>(path);
      if (stale !== null) {
        setState((s) => ({ ...s, data: stale, loading: false, error: null }));
      } else {
        setState((s) => ({ ...s, loading: true, error: null }));
      }
    }

    let cancelled = false;
    api.get<T>(path).then((result: ApiResult<T>) => {
      if (cancelled) return;
      if (result.ok) {
        writeCache(path, result.data);
        setState({ data: result.data, loading: false, error: null });
      } else {
        setState((s) => ({ ...s, loading: false, error: result.error }));
      }
    });

    return () => { cancelled = true; };
  }, [path, trigger]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...state, refetch };
}


// ─── useApiMutation ───────────────────────────────────────────────────────────

type MutationMethod = 'post' | 'patch' | 'put' | 'delete';

interface MutationOptions<TData> {
  /** Called on success with the returned data */
  onSuccess?: (data: TData) => void;
  /** Called on error with the error message */
  onError?: (error: string) => void;
  /** Auto-show a success toast with this message */
  successMessage?: string;
  /** Auto-show an error toast. If omitted, uses the raw API error message */
  errorMessage?: string;
}

interface MutationState<TData> {
  loading: boolean;
  error: string | null;
  data: TData | null;
}

/**
 * Standard write hook for POST / PATCH / PUT / DELETE operations.
 *
 * Eliminates the repeated inline pattern of:
 *   const [loading, setLoading] = useState(false);
 *   const result = await api.post(path, body);
 *   setLoading(false);
 *   if (result.ok) { toast.success('...'); } else { toast.error('...'); }
 *
 * Usage:
 *   const { mutate, loading } = useApiMutation<Holiday>(api, 'post', '/api/auth/holidays');
 *
 *   await mutate(
 *     { name, date },
 *     { successMessage: 'Holiday added', onSuccess: () => refetch() },
 *   );
 *
 * For dynamic paths (e.g. PATCH /api/auth/holidays/:id), pass the path
 * with the id baked in. Create a new call per mutation or use the raw api
 * client directly for one-offs.
 */
export function useApiMutation<TData = unknown, TBody = unknown>(
  api: ApiClient,
  method: MutationMethod,
  path: string,
) {
  const [state, setState] = useState<MutationState<TData>>({
    loading: false,
    error: null,
    data: null,
  });

  const mutate = useCallback(
    async (
      body?: TBody,
      options?: MutationOptions<TData>,
    ): Promise<ApiResult<TData>> => {
      setState({ loading: true, error: null, data: null });

      const result: ApiResult<TData> =
        method === 'delete'
          ? await api.delete<TData>(path)
          : await api[method]<TData>(path, body);

      if (result.ok) {
        setState({ loading: false, error: null, data: result.data });
        if (options?.successMessage) {
          toast.success(options.successMessage);
        }
        options?.onSuccess?.(result.data);
      } else {
        const err = result.error ?? 'An unexpected error occurred';
        setState({ loading: false, error: err, data: null });
        toast.error(options?.errorMessage ?? err);
        options?.onError?.(err);
      }

      return result;
    },
    [api, method, path],
  );

  /** Reset the mutation state without firing a request */
  const reset = useCallback(() => {
    setState({ loading: false, error: null, data: null });
  }, []);

  return { ...state, mutate, reset };
}
