import { useEffect, useState, useCallback, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { ShieldOff, Clock, XCircle } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { CompanyProvider } from '@/hooks/use-company';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ROUTES, ACCESS_PHASE_MESSAGES } from '@/lib/constants';
import type { CompanyGateResponse } from '@/types';
import { CompanyRegistrationPage } from '@/features/auth/company-registration-page';

type Phase = 'loading' | 'ok' | 'needs_registration' | 'denied' | 'error';

// ─── Session cache ────────────────────────────────────────────────────────────
// Stores the /api/auth/company-dashboard-gate response in sessionStorage so
// that in-app navigations and React re-renders don't re-trigger the gate check.
// The cache is scoped to the browser tab and expires after TTL_MS.
// It is cleared on sign-out, 401, or hard errors.

const CACHE_KEY = 'wf_company_gate_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

interface CachedGate {
  data: CompanyGateResponse;
  phase: Phase;
  cachedAt: number;
}

function readGateCache(): CachedGate | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedGate;
    if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
      sessionStorage.removeItem(CACHE_KEY);
      return null;
    }
    return entry;
  } catch {
    sessionStorage.removeItem(CACHE_KEY);
    return null;
  }
}

function writeGateCache(data: CompanyGateResponse, phase: Phase): void {
  try {
    const entry: CachedGate = { data, phase, cachedAt: Date.now() };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // sessionStorage might be full — silently ignore
  }
}

export function clearCompanyGateCache(): void {
  sessionStorage.removeItem(CACHE_KEY);
}

// ─── Component ────────────────────────────────────────────────────────────────

export function CompanyGate() {
  const { api, signOut } = useAuth();
  const navigate = useNavigate();

  // Read cache synchronously before the first render — no loading flash on
  // every navigation after the initial login.
  const cachedEntry = useRef(readGateCache());
  const initial = cachedEntry.current;

  const [phase, setPhase] = useState<Phase>(initial?.phase ?? 'loading');
  const [gateData, setGateData] = useState<CompanyGateResponse | null>(initial?.data ?? null);
  const [accessPhase, setAccessPhase] = useState<string>(
    initial?.data?.accessPhase ?? '',
  );
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  /** Incrementing this triggers a fresh gate re-check after registration */
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    // If we already have a valid cached result AND this is not a forced refresh
    // (refreshKey === 0), skip the API call entirely.
    if (refreshKey === 0 && readGateCache() !== null) return;

    let cancelled = false;
    setPhase('loading');

    (async () => {
      const selectedId = localStorage.getItem('wf_selected_company_id');
      const url = selectedId ? `/api/auth/company-dashboard-gate?companyId=${selectedId}` : '/api/auth/company-dashboard-gate';
      const result = await api.get<CompanyGateResponse>(url);
      if (cancelled) return;

      if (result.ok) {
        const data = result.data;

        if (data.needsRegistration) {
          clearCompanyGateCache();
          setGateData(null);
          setPhase('needs_registration');
          return;
        }

        setGateData(data);

        if (data.needsApproval || data.invalidRole) {
          const nextPhase: Phase = 'denied';
          setAccessPhase(data.accessPhase ?? 'denied');
          setPhase(nextPhase);
          // Don't cache denied — they may get approved and we want a fresh check
        } else {
          writeGateCache(data, 'ok');
          setPhase('ok');
        }
      } else if (result.status === 401) {
        clearCompanyGateCache();
        navigate(ROUTES.signIn, { replace: true });
      } else {
        clearCompanyGateCache();
        setErrorDetail(result.error ?? null);
        setPhase('error');
      }
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const handleSignOut = async () => {
    clearCompanyGateCache();
    await signOut();
    navigate(ROUTES.signIn, { replace: true });
  };

  const handleRegistered = useCallback(() => {
    clearCompanyGateCache();
    setRefreshKey((k) => k + 1);
  }, []);

  // ── Loading ───────────────────────────────────────────────────────────────
  // Only shown on first visit of the session (cache empty).
  // On subsequent in-app navigations the cached phase is 'ok' so this
  // branch is never entered — no white flash.
  if (phase === 'loading') {
    return null;
  }

  // ── Needs registration ────────────────────────────────────────────────────
  if (phase === 'needs_registration') {
    return <CompanyRegistrationPage onRegistered={handleRegistered} />;
  }

  // ── Denied ────────────────────────────────────────────────────────────────
  if (phase === 'denied') {
    if (accessPhase === 'wrong_app_use_mobile') {
      const systemRole = gateData?.systemrole ? gateData.systemrole.charAt(0).toUpperCase() + gateData.systemrole.slice(1) : 'Employee';
      return (
        <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-brand-100 mb-2">
            <ShieldOff className="size-8 text-brand-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Use the WhiteFleet Mobile App
            </h1>
            <p className="mt-3 max-w-md text-sm text-slate-600 leading-relaxed">
              Your account is set up as an <strong>{systemRole === 'User' ? 'Employee' : systemRole === 'Manager' ? 'Supervisor' : systemRole}</strong>. The management dashboard is for Admins, Supervisors, and Accountants only.
            </p>
            <p className="mt-3 max-w-md text-sm text-slate-600 leading-relaxed">
              Download the WhiteFleet mobile app to access your tasks, shifts, and payslips.
            </p>
          </div>
          <div className="mt-4 flex gap-3">
            <Button variant="outline" className="w-32">App Store</Button>
            <Button variant="outline" className="w-32">Google Play</Button>
          </div>
          <div className="mt-6 flex flex-col items-center gap-4">
            <span className="text-xs text-muted-foreground uppercase tracking-widest">— or —</span>
            <p className="text-sm text-slate-500">Contact your company admin to change your role.</p>
            <Button variant="ghost" onClick={handleSignOut} className="text-slate-500 hover:text-slate-900">
              Sign out
            </Button>
          </div>
        </div>
      );
    }

    if (accessPhase === 'released_from_all') {
      const companies = gateData?.allCompanies || [];
      const getInitials = (name?: string | null) => {
        if (!name?.trim()) return 'C';
        return name.trim().split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'C';
      };

      return (
        <div className="flex min-h-svh flex-col items-center justify-center gap-6 px-4 bg-muted/30">
          <div className="w-full max-w-md bg-card rounded-xl border shadow-sm p-8 text-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10 text-destructive mx-auto mb-4">
              <XCircle className="size-8" />
            </div>
            <h1 className="text-2xl font-bold text-card-foreground">Access Revoked</h1>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              You have been released from all administrative workspaces. You no longer have access to the dashboard.
            </p>
            
            {companies.length > 0 && (
              <div className="mt-6 text-left">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Workspace History</h3>
                <div className="space-y-2">
                  {companies.map(c => (
                    <div key={c.id} className="flex items-center justify-between p-3 rounded-lg border bg-muted/40">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8 rounded-md">
                          <AvatarImage src={c.logo ?? undefined} />
                          <AvatarFallback className="rounded-md bg-muted text-muted-foreground text-xs">{getInitials(c.name)}</AvatarFallback>
                        </Avatar>
                        <span className="text-sm font-medium">{c.name}</span>
                      </div>
                      <Badge variant="outline" className="text-[10px] text-destructive border-destructive/50">Released</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-8 pt-6 border-t">
              <Button onClick={handleSignOut} className="w-full">
                Log Out
              </Button>
            </div>
          </div>
        </div>
      );
    }

    const isPending = accessPhase?.includes('pending') || accessPhase === 'no_employee_membership';
    const Icon = isPending ? Clock : XCircle;
    const message = ACCESS_PHASE_MESSAGES[accessPhase] ?? 'Access is restricted for your account.';

    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex size-16 items-center justify-center rounded-full bg-muted">
          <Icon className="size-8 text-muted-foreground" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">
            {isPending ? 'Access Pending' : 'Access Restricted'}
          </h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">{message}</p>
        </div>
        <Button variant="outline" onClick={handleSignOut}>
          Sign out
        </Button>
      </div>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────
  if (phase === 'error') {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
        <ShieldOff className="size-12 text-muted-foreground" />
        <div>
          <h1 className="text-xl font-semibold">Could not load workspace</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Make sure the backend on port 5001 is running.
          </p>
          {errorDetail && (
            <p className="mt-2 max-w-md text-sm text-destructive">{errorDetail}</p>
          )}
        </div>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  const handleSwitchCompany = (companyId: string) => {
    localStorage.setItem('wf_selected_company_id', companyId);
    clearCompanyGateCache();
    setRefreshKey(k => k + 1);
  };

  // ── OK — render the full dashboard ────────────────────────────────────────
  return (
    <CompanyProvider value={gateData!} onSwitchCompany={handleSwitchCompany}>
      <Outlet />
    </CompanyProvider>
  );
}
