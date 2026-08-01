import { env } from '@/src/lib/env';

/**
 * Supabase storage URLs are minted by the SERVER using its own SUPABASE_URL.
 * In local dev that is often http://127.0.0.1:54321, which is unreachable from a
 * phone (127.0.0.1 means the phone itself). The app knows the reachable host via
 * EXPO_PUBLIC_SUPABASE_URL, so we rewrite the origin of any Supabase storage URL
 * to that host at render time. This also repairs rows saved before the env was
 * fixed — no DB migration needed.
 *
 * Pass-throughs: data: URIs, empty/null, and non-storage URLs are returned as-is.
 */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '0.0.0.0', '10.0.2.2']);

export function normalizeStorageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  // Inline data URIs render directly — never rewrite.
  if (trimmed.startsWith('data:')) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed; // relative or malformed — hand back untouched
  }

  // Only touch Supabase storage object URLs.
  const isStorageUrl = parsed.pathname.includes('/storage/v1/object/');
  if (!isStorageUrl) return trimmed;

  let target: URL;
  try {
    target = new URL(env.supabaseUrl);
  } catch {
    return trimmed;
  }

  // If the stored host is unreachable (localhost) OR simply differs from the
  // configured host, swap the origin to the reachable one. The path/query stays.
  if (LOCAL_HOSTS.has(parsed.hostname) || parsed.host !== target.host) {
    parsed.protocol = target.protocol;
    parsed.host = target.host; // host includes port
    return parsed.toString();
  }

  return trimmed;
}
