/**
 * Lightweight in-memory cache for GET API responses.
 * Implements stale-while-revalidate: cached data is returned immediately
 * while a background refresh runs. This eliminates loading skeletons on
 * repeat visits to pages the user has already seen.
 *
 * Scope: module-level singleton — persists across route changes but is
 * cleared when the tab closes (unlike localStorage).
 *
 * Usage: consumed exclusively by useApiQuery. Do not use directly.
 */

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

// Default TTL: 5 minutes — data is considered fresh for this window.
// After TTL a background re-fetch runs but cached data is still shown.
const DEFAULT_TTL_MS = 5 * 60 * 1000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const store = new Map<string, CacheEntry<any>>();

/** Returns cached data if it exists (regardless of freshness). */
export function readCache<T>(key: string): T | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  return entry ? entry.data : null;
}

/** Returns true if the cached entry is younger than TTL_MS. */
export function isFresh(key: string, ttlMs = DEFAULT_TTL_MS): boolean {
  const entry = store.get(key);
  if (!entry) return false;
  return Date.now() - entry.cachedAt < ttlMs;
}

/** Write a value into the cache. */
export function writeCache<T>(key: string, data: T): void {
  store.set(key, { data, cachedAt: Date.now() });
}

/** Remove a single entry (call after mutations that invalidate it). */
export function invalidateCache(key: string): void {
  store.delete(key);
}

/**
 * Remove all entries whose key starts with prefix.
 * Useful for invalidating a whole resource group, e.g. invalidatePrefix('/api/resource-center/roles').
 */
export function invalidatePrefix(prefix: string): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

/** Wipe everything — called on sign-out. */
export function clearAllCache(): void {
  store.clear();
}
