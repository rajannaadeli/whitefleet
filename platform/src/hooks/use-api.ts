import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiClient } from '@/lib/api-client';
import { readCache, writeCache, isFresh } from '@/lib/api-cache';
import { toast } from 'sonner';

interface QueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Data-fetching hook with stale-while-revalidate caching.
 * - First visit: fetches data, shows a loader, caches result.
 * - Subsequent visits: returns cached data instantly (no skeleton flash),
 *   silently re-fetches in background if the entry is older than 5 minutes.
 * - refetch(): always hits the network and updates cache.
 */
export function useApiQuery<T>(
  api: ApiClient,
  path: string | null,
): QueryState<T> & { refetch: () => void } {
  const cached = path ? readCache<T>(path) : null;
  const [state, setState] = useState<QueryState<T>>({
    data: cached,
    loading: path !== null && cached === null,
    error: null,
  });
  const [trigger, setTrigger] = useState(0);
  const isForcedRefetch = useRef(false);

  const refetch = useCallback(() => {
    isForcedRefetch.current = true;
    setTrigger((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return;
    }

    const isForced = isForcedRefetch.current;
    isForcedRefetch.current = false;

    if (!isForced && isFresh(path) && readCache<T>(path) !== null) {
      setState({ data: readCache<T>(path), loading: false, error: null });
      return;
    }

    const stale = readCache<T>(path);
    if (stale !== null) {
      setState((s) => ({ ...s, data: stale, loading: false, error: null }));
    } else {
      setState((s) => ({ ...s, loading: true, error: null }));
    }

    let cancelled = false;
    api.get<T>(path).then((result) => {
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


interface MutationState {
  loading: boolean;
  error: string | null;
}

type MutationOptions<TResult> = {
  successMessage?: string;
  onSuccess?: (data: TResult) => void;
};

type MutationFn<TBody, TResult> = (body: TBody, options?: MutationOptions<TResult>) => Promise<TResult | null>;

export function useApiMutation<TBody, TResult = unknown>(
  fn: (body: TBody) => Promise<{ ok: boolean; data?: TResult; error?: string }>,
): MutationState & { mutate: MutationFn<TBody, TResult> } {
  const [state, setState] = useState<MutationState>({ loading: false, error: null });

  const mutate: MutationFn<TBody, TResult> = async (body, options) => {
    setState({ loading: true, error: null });
    const result = await fn(body);
    if (result.ok) {
      setState({ loading: false, error: null });
      if (options?.successMessage) toast.success(options.successMessage);
      if (options?.onSuccess) options.onSuccess(result.data as TResult);
      return result.data ?? null;
    } else {
      const error = result.error ?? 'Unknown error';
      setState({ loading: false, error });
      toast.error(error);
      return null;
    }
  };

  return { ...state, mutate };
}
