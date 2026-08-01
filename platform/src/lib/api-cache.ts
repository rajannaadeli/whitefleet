/**
 * Lightweight in-memory cache for GET API responses.
 * Implements stale-while-revalidate: cached data is returned immediately
 * while a background refresh runs.
 */

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const store = new Map<string, CacheEntry<any>>();

export function readCache<T>(key: string): T | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  return entry ? entry.data : null;
}

export function isFresh(key: string, ttlMs = DEFAULT_TTL_MS): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  return Date.now() - entry.cachedAt < ttlMs;
}

export function writeCache<T>(key: string, data: T): void {
  store.set(key, { data, cachedAt: Date.now() });
}

export function invalidateCache(key: string): void {
  store.delete(key);
}

export function invalidatePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

export function clearAllCache(): void {
  store.clear();
}
