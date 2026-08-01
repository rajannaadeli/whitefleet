import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Loader2, ShieldOff } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { PlatformSessionProvider } from '@/hooks/use-platform-session';
import { Button } from '@/components/ui/button';
import type { PlatformMe } from '@/types';

type Phase = 'loading' | 'ok' | 'denied' | 'error';

// ─── Session cache ────────────────────────────────────────────────────────────
// Stores the /api/platform/me response in sessionStorage so that tab switches
// and in-app navigations don't re-trigger the "Verifying platform access…" screen.
// The cache is scoped to the browser tab (sessionStorage) and expires after
// TTL_MS. It is cleared on sign-out, 403, or server error.

const CACHE_KEY = 'wf_platform_me_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CachedEntry {
  data: PlatformMe;
  cachedAt: number;
}

function readCache(): PlatformMe | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedEntry;
    // Reject stale entries
    if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    return entry.data;
  } catch {
    // Corrupted entry — remove it
    sessionStorage.removeItem(CACHE_KEY);
    return null;
  }
}

function writeCache(data: PlatformMe): void {
  try {
    const entry: CachedEntry = { data, cachedAt: Date.now() };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // sessionStorage might be full or disabled — silently ignore
  }
}

/** Call this on sign-out so the next login re-verifies cleanly. */
export function clearPlatformCache(): void {
  sessionStorage.removeItem(CACHE_KEY);
}

// ─── Component ────────────────────────────────────────────────────────────────

export function PlatformGate() {
  const { session, api, signOut } = useAuth();

  // Lazy initialisers — only run once on mount, never on re-renders.
  // If a valid cache entry exists, jump straight to 'ok' with no loader.
  const [phase, setPhase] = useState<Phase>(() =>
    readCache() !== null ? 'ok' : 'loading',
  );
  const [platformMe, setPlatformMe] = useState<PlatformMe | null>(() =>
    readCache(),
  );
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;

    // Valid cache hit → skip the API call entirely, nothing to do.
    if (readCache() !== null) return;

    let cancelled = false;
    setPhase('loading');

    (async () => {
      const result = await api.get<PlatformMe>('/api/platform/me');
      if (cancelled) return;

      if (result.ok) {
        writeCache(result.data);
        setPlatformMe(result.data);
        setPhase('ok');
      } else if (result.status === 403) {
        clearPlatformCache();
        setPhase('denied');
      } else {
        clearPlatformCache();
        setErrorDetail(result.error ?? null);
        setPhase('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [session, api]);

  // ── Sign-out ────────────────────────────────────────────────────────────────
  const handleSignOut = async () => {
    clearPlatformCache();
    await signOut();
    window.location.href = '/sign-in';
  };

  // ── Loading ─────────────────────────────────────────────────────────────────
  // Only shown on the very first visit of the session (cache is empty).
  if (phase === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
          <p className="text-sm">Verifying platform access…</p>
        </div>
      </div>
    );
  }

  // ── Denied ──────────────────────────────────────────────────────────────────
  if (phase === 'denied') {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <ShieldOff className="size-12 text-muted-foreground" />
        <div>
          <h1 className="text-xl font-semibold">No platform access</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your account is not listed as WhiteFleet platform staff.
            <br />Ask an administrator to add you to the{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">platform_staff</code> table.
          </p>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>
    );
  }

  // ── Error ───────────────────────────────────────────────────────────────────
  if (phase === 'error' || !platformMe) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-semibold">Could not verify access</h1>
        <p className="text-sm text-muted-foreground">
          Check the backend on port 5001 is running. API calls proxy via{' '}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">/api</code>.
        </p>
        {errorDetail && (
          <p className="max-w-md text-sm text-destructive">{errorDetail}</p>
        )}
        <Button variant="outline" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  // ── OK — render the platform ─────────────────────────────────────────────────
  return (
    <PlatformSessionProvider
      value={{
        userId: platformMe.user.id,
        email: platformMe.user.email,
        role: platformMe.platform.role,
      }}
    >
      <Outlet />
    </PlatformSessionProvider>
  );
}
