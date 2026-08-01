import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Size-aware secure storage.
 *
 * expo-secure-store caps each value at ~2KB (a SecureStore warning, and a hard
 * failure on some Android devices). A Supabase session — JWT + refresh token +
 * user object — routinely exceeds that, so a naive adapter would silently fail
 * to persist and the user would be logged out on every cold start.
 *
 * Strategy: write a small manifest at <key> recording the chunk count, then
 * store the value split across <key>.0, <key>.1, ... Each chunk stays under the
 * limit. Reads reassemble; writes clear stale chunks. A plain (unchunked)
 * legacy value at <key> is still read transparently.
 *
 * On native: uses expo-secure-store (Keychain / Keystore).
 * On web (browser): falls back to localStorage.
 * On SSR (Node.js during expo-router rendering): uses an in-memory Map
 * so the server never crashes — the session isn't needed server-side anyway.
 */

// ---------------------------------------------------------------------------
// Runtime environment detection
// ---------------------------------------------------------------------------

/**
 * Detect whether we have a *working* localStorage. Node 19+ ships an
 * experimental `localStorage` global, but inside Expo's SSR renderer it is
 * either missing or a non-functional stub. We probe with a try/catch so we
 * never crash regardless of the Node version.
 */
function hasWorkingLocalStorage(): boolean {
  try {
    if (typeof globalThis.localStorage === 'undefined') return false;
    const testKey = '__wf_ls_probe__';
    globalThis.localStorage.setItem(testKey, '1');
    globalThis.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

const IS_NATIVE = Platform.OS !== 'web';
const HAS_LOCAL_STORAGE = !IS_NATIVE && hasWorkingLocalStorage();

/**
 * In-memory fallback for SSR / broken-localStorage contexts.
 * Values are discarded between requests — that's fine because the server never
 * needs a real Supabase session.
 */
const memoryStore = new Map<string, string>();

// ---------------------------------------------------------------------------
// Chunking constants
// ---------------------------------------------------------------------------

const CHUNK_SIZE = 1800; // headroom under the ~2KB limit
const MANIFEST_PREFIX = '__wf_chunked__:'; // marks a manifest vs. a plain value

function chunkKey(key: string, i: number) {
  return `${key}.${i}`;
}

// ---------------------------------------------------------------------------
// Platform-safe low-level helpers
// ---------------------------------------------------------------------------

async function storeGet(key: string): Promise<string | null> {
  if (IS_NATIVE) return SecureStore.getItemAsync(key);
  if (HAS_LOCAL_STORAGE) return globalThis.localStorage.getItem(key);
  return memoryStore.get(key) ?? null;
}

async function storeSet(key: string, value: string): Promise<void> {
  if (IS_NATIVE) return SecureStore.setItemAsync(key, value);
  if (HAS_LOCAL_STORAGE) { globalThis.localStorage.setItem(key, value); return; }
  memoryStore.set(key, value);
}

async function storeDelete(key: string): Promise<void> {
  if (IS_NATIVE) return SecureStore.deleteItemAsync(key);
  if (HAS_LOCAL_STORAGE) { globalThis.localStorage.removeItem(key); return; }
  memoryStore.delete(key);
}

async function clearChunks(key: string, count: number) {
  const ops: Promise<void>[] = [];
  for (let i = 0; i < count; i++) ops.push(storeDelete(chunkKey(key, i)));
  await Promise.all(ops);
}

// ---------------------------------------------------------------------------
// Public adapter — drop-in replacement for Supabase's storage interface
// ---------------------------------------------------------------------------

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const head = await storeGet(key);
    if (head == null) return null;

    // Plain legacy value — return as-is.
    if (!head.startsWith(MANIFEST_PREFIX)) return head;

    const count = Number(head.slice(MANIFEST_PREFIX.length));
    if (!Number.isFinite(count) || count <= 0) return null;

    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => storeGet(chunkKey(key, i))),
    );
    if (parts.some((p) => p == null)) return null; // corrupted/partial write
    return parts.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    // Remove any previous chunked layout before rewriting.
    const prevHead = await storeGet(key);
    if (prevHead?.startsWith(MANIFEST_PREFIX)) {
      const prevCount = Number(prevHead.slice(MANIFEST_PREFIX.length));
      if (Number.isFinite(prevCount)) await clearChunks(key, prevCount);
    }

    if (value.length <= CHUNK_SIZE) {
      await storeSet(key, value);
      return;
    }

    const count = Math.ceil(value.length / CHUNK_SIZE);
    const writes: Promise<void>[] = [];
    for (let i = 0; i < count; i++) {
      writes.push(storeSet(chunkKey(key, i), value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)));
    }
    await Promise.all(writes);
    await storeSet(key, `${MANIFEST_PREFIX}${count}`);
  },

  async removeItem(key: string): Promise<void> {
    const head = await storeGet(key);
    if (head?.startsWith(MANIFEST_PREFIX)) {
      const count = Number(head.slice(MANIFEST_PREFIX.length));
      if (Number.isFinite(count)) await clearChunks(key, count);
    }
    await storeDelete(key);
  },
};
