import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock, CheckSquare, Package, ShieldCheck, ShieldAlert, AlertCircle,
  ChevronRight, ChevronLeft, ExternalLink, Mail, Briefcase, Building2,
  Hash, ArrowUpRight, ListChecks, CircleDot,
} from 'lucide-react';
import { format } from 'date-fns';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import { ROUTES } from '@/lib/constants';
import { getAssetCategory } from '@/lib/asset-categories';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  systemrole: string;
  designationName: string | null;
  department: { id: string; name: string } | null;
  clockStatus: 'clocked_in' | 'completed' | 'not_in';
  checkInTime: string | null;
  checkOutTime: string | null;
  totalMinutesToday: number | null;
  lastLat: number | null;
  lastLng: number | null;
  activeTaskCount: number;
  awaitingApprovalCount: number;
  assetCount: number;
  docsPending: number;
  docsExpiringSoon: number;
}

interface WorkerAsset {
  id: string;
  name: string;
  serial: string | null;
  category: string;
  templateName: string;
  status: string;
  assignedAt: string | null;
}

interface WorkerTask {
  id: string;
  name: string;
  status: string;
  priority: string;
  dueDate: string | null;
  templateName: string;
}

type DrawerView = 'overview' | 'assets' | 'tasks';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getInitials(name: string, email: string): string {
  const base = name || email || 'U';
  return base.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'U';
}

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDuration(min: number | null): string {
  if (min == null) return '—';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const TASK_STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  assigned: { label: 'Assigned', cls: 'text-blue-700 border-blue-200 bg-blue-50', dot: 'bg-blue-500' },
  pending: { label: 'Pending', cls: 'text-slate-600 border-slate-200 bg-slate-50', dot: 'bg-slate-400' },
  in_progress: { label: 'In progress', cls: 'text-indigo-700 border-indigo-200 bg-indigo-50', dot: 'bg-indigo-500' },
  completed: { label: 'Awaiting approval', cls: 'text-amber-700 border-amber-200 bg-amber-50', dot: 'bg-amber-500' },
  verified: { label: 'Verified', cls: 'text-emerald-700 border-emerald-200 bg-emerald-50', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejected', cls: 'text-rose-700 border-rose-200 bg-rose-50', dot: 'bg-rose-500' },
};
function taskStatus(s: string) { return TASK_STATUS[s] ?? { label: s || '—', cls: 'text-muted-foreground border-muted', dot: 'bg-muted-foreground' }; }

// ─── Clock status pill ────────────────────────────────────────────────────────

function ClockPill({ m }: { m: TeamMember }) {
  if (m.clockStatus === 'clocked_in') {
    return <Badge variant="outline" className="gap-1 text-xs text-emerald-700 border-emerald-200 bg-emerald-50"><span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" /> Clocked in</Badge>;
  }
  if (m.clockStatus === 'completed') {
    return <Badge variant="outline" className="gap-1 text-xs text-slate-600 border-slate-200 bg-slate-50"><CheckSquare className="size-3" /> Shift done</Badge>;
  }
  return <Badge variant="outline" className="gap-1 text-xs text-muted-foreground border-muted-foreground/20 bg-muted/40"><Clock className="size-3" /> Not in</Badge>;
}

// ─── Sub-section header ───────────────────────────────────────────────────────

function SubHeader({ title, count, onBack }: { title: string; count?: number; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ChevronLeft className="size-4" /> Back
      </button>
      <span className="text-muted-foreground">/</span>
      <span className="text-sm font-semibold">{title}</span>
      {count != null && <Badge variant="secondary" className="text-xs">{count}</Badge>}
    </div>
  );
}

// ─── Assets sub-section ───────────────────────────────────────────────────────

function AssetsSection({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { api } = useAuth();
  const navigate = useNavigate();
  const { data, loading } = useApiQuery<WorkerAsset[]>(api, `/api/resource-center/users/${userId}/assets`);
  const assets = Array.isArray(data) ? data : [];

  return (
    <div>
      <SubHeader title="Assigned Assets" count={loading ? undefined : assets.length} onBack={onBack} />
      {loading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : assets.length === 0 ? (
        <EmptyState icon={<Package className="size-6" />} title="No assets assigned" description="This worker has no equipment or assets checked out." />
      ) : (
        <div className="space-y-2 pt-4">
          {assets.map((a) => {
            const cat = getAssetCategory(a.category);
            return (
              <div key={a.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg border ${cat.tone}`}><cat.icon className="size-4" /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{a.name}</p>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-0.5"><Hash className="size-2.5" />{a.serial ?? a.id.slice(0, 8)}</span>
                    <span>·</span>
                    <span>{cat.label}</span>
                    {a.assignedAt && <><span>·</span><span>since {format(new Date(a.assignedAt), 'd MMM')}</span></>}
                  </div>
                </div>
                <Badge variant="outline" className={`text-[10px] ${cat.tone}`}>{cat.label}</Badge>
              </div>
            );
          })}
        </div>
      )}
      <Button variant="outline" size="sm" onClick={() => navigate(ROUTES.assets)} className="w-full mt-3 gap-1.5">
        <ExternalLink className="size-3.5" /> Open Assets page
      </Button>
    </div>
  );
}

// ─── Tasks sub-section ────────────────────────────────────────────────────────

function TasksSection({ userId, onBack }: { userId: string; onBack: () => void }) {
  const { api } = useAuth();
  const navigate = useNavigate();
  const { data, loading } = useApiQuery<WorkerTask[]>(api, `/api/resource-center/users/${userId}/tasks`);
  const tasks = (Array.isArray(data) ? data : []).filter((t) => t.status !== 'verified' && t.status !== 'rejected');

  return (
    <div>
      <SubHeader title="Active Tasks" count={loading ? undefined : tasks.length} onBack={onBack} />
      {loading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : tasks.length === 0 ? (
        <EmptyState icon={<ListChecks className="size-6" />} title="No active tasks" description="This worker has no open tasks right now." />
      ) : (
        <div className="space-y-2 pt-4">
          {tasks.map((t) => {
            const st = taskStatus(t.status);
            return (
              <div key={t.id} className="rounded-xl border bg-card p-3">
                <div className="flex items-start gap-2.5">
                  <CircleDot className={`size-3.5 mt-0.5 shrink-0 text-white rounded-full ${st.dot}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-tight">{t.name || t.templateName || 'Task'}</p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                      <Badge variant="outline" className={`text-[10px] ${st.cls}`}>{st.label}</Badge>
                      {t.priority && <span className="capitalize">{t.priority} priority</span>}
                      {t.dueDate && <><span>·</span><span>due {format(new Date(t.dueDate), 'd MMM')}</span></>}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Button variant="outline" size="sm" onClick={() => navigate(ROUTES.jobApprovals)} className="w-full mt-3 gap-1.5">
        <ArrowUpRight className="size-3.5" /> Review in Job Approvals
      </Button>
    </div>
  );
}

// ─── Overview ─────────────────────────────────────────────────────────────────

function StatCell({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-2 py-3 text-center">
      <span className={`text-xl font-semibold tabular-nums leading-none ${tone ?? ''}`}>{value}</span>
      <span className="mt-1 text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

function ActionRow({ icon, tone, label, sub, count, countTone, onClick }: {
  icon: React.ReactNode; tone: string; label: string; sub: string;
  count?: number; countTone?: string; onClick?: () => void;
}) {
  const interactive = !!onClick;
  const Comp = interactive ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={`group flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition-all ${interactive ? 'hover:border-primary/40 cursor-pointer' : ''}`}
    >
      <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${tone}`}>{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-tight">{label}</p>
        <p className="text-[11px] text-muted-foreground truncate">{sub}</p>
      </div>
      {count != null && (
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${countTone ?? 'bg-muted text-foreground'}`}>{count}</span>
      )}
      {interactive && <ChevronRight className="size-4 shrink-0 text-muted-foreground/40 group-hover:text-foreground group-hover:translate-x-0.5 transition-all" />}
    </Comp>
  );
}

const STATUS_ACCENT: Record<TeamMember['clockStatus'], string> = {
  clocked_in: 'from-emerald-500/15',
  completed: 'from-indigo-500/12',
  not_in: 'from-muted',
};

function Overview({ m, onOpenProfile, onView }: { m: TeamMember; onOpenProfile: () => void; onView: (v: DrawerView) => void }) {
  const complianceClear = m.docsPending === 0 && m.docsExpiringSoon === 0;
  const complianceCount = m.docsPending + m.docsExpiringSoon;

  return (
    <div className="space-y-4">
      {/* Hero */}
      <div className={`-mx-5 -mt-2 px-5 pt-3 pb-4 ${STATUS_ACCENT[m.clockStatus]}`}>
        <div className="flex items-start gap-3.5">
          <Avatar className="size-16 ring-2 ring-background shadow-sm">
            <AvatarImage src={m.profilePhoto ?? undefined} />
            <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">{getInitials(m.name, m.email)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-lg font-semibold leading-tight truncate">{m.name}</p>
            <a href={`mailto:${m.email}`} className="mt-0.5 inline-flex items-center gap-1 text-sm text-muted-foreground truncate hover:text-foreground transition-colors">
              <Mail className="size-3 shrink-0" /><span className="truncate">{m.email}</span>
            </a>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <ClockPill m={m} />
              {m.designationName && <Badge variant="secondary" className="gap-1 text-xs font-normal"><Briefcase className="size-3" />{m.designationName}</Badge>}
              {m.department && <Badge variant="outline" className="gap-1 text-xs font-normal"><Building2 className="size-3" />{m.department.name}</Badge>}
            </div>
          </div>
        </div>
      </div>

      {/* At-a-glance stats */}
      <div className="grid grid-cols-3 divide-x rounded-xl border bg-card">
        <StatCell label="Hours today" value={m.totalMinutesToday != null ? formatDuration(m.totalMinutesToday) : '—'} tone={m.clockStatus === 'clocked_in' ? 'text-emerald-600' : ''} />
        <StatCell label="Active tasks" value={m.activeTaskCount} tone={m.activeTaskCount > 0 ? 'text-indigo-600' : ''} />
        <StatCell label="Assets" value={m.assetCount} tone={m.assetCount > 0 ? 'text-blue-600' : ''} />
      </div>

      {/* Today's attendance */}
      <div className="rounded-xl border p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Today's attendance</p>
          <ClockPill m={m} />
        </div>
        {m.clockStatus === 'not_in' ? (
          <p className="mt-2 text-sm text-muted-foreground">Has not clocked in today.</p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div><p className="text-[11px] text-muted-foreground">Clock in</p><p className="text-sm font-medium tabular-nums">{formatTime(m.checkInTime)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Clock out</p><p className="text-sm font-medium tabular-nums">{m.clockStatus === 'clocked_in' ? '—' : formatTime(m.checkOutTime)}</p></div>
            <div><p className="text-[11px] text-muted-foreground">Worked</p><p className="text-sm font-medium tabular-nums">{formatDuration(m.totalMinutesToday)}</p></div>
          </div>
        )}
        {m.lastLat != null && m.lastLng != null && (
          <p className="mt-3 pt-2.5 border-t text-[11px] text-muted-foreground">Last clock location · {m.lastLat.toFixed(4)}, {m.lastLng.toFixed(4)}</p>
        )}
      </div>

      {/* Sections */}
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-0.5">Details</p>
        <ActionRow
          icon={<CheckSquare className="size-5" />} tone="bg-indigo-50 text-indigo-600"
          label="Active tasks"
          sub={m.awaitingApprovalCount > 0 ? `${m.awaitingApprovalCount} awaiting your approval` : m.activeTaskCount > 0 ? 'Open tasks in progress' : 'No open tasks'}
          count={m.activeTaskCount} countTone={m.activeTaskCount > 0 ? 'bg-indigo-100 text-indigo-700' : undefined}
          onClick={() => onView('tasks')}
        />
        <ActionRow
          icon={<Package className="size-5" />} tone="bg-blue-50 text-blue-600"
          label="Assigned assets"
          sub={m.assetCount > 0 ? 'Equipment & vehicles checked out' : 'Nothing assigned'}
          count={m.assetCount} countTone={m.assetCount > 0 ? 'bg-blue-100 text-blue-700' : undefined}
          onClick={() => onView('assets')}
        />
        <ActionRow
          icon={complianceClear ? <ShieldCheck className="size-5" /> : <ShieldAlert className="size-5" />}
          tone={complianceClear ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}
          label="Compliance"
          sub={complianceClear ? 'All documents in order' : [m.docsPending ? `${m.docsPending} pending` : '', m.docsExpiringSoon ? `${m.docsExpiringSoon} expiring soon` : ''].filter(Boolean).join(' · ')}
          count={complianceClear ? undefined : complianceCount}
          countTone="bg-amber-100 text-amber-700"
        />
      </div>

      <Button onClick={onOpenProfile} variant="outline" className="w-full gap-1.5 mt-1">
        <ExternalLink className="size-4" /> Open full profile
      </Button>
    </div>
  );
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

export function TeamMemberDrawer({
  open, member, userId, loading, onOpenChange,
}: {
  open: boolean;
  member: TeamMember | null;
  userId: string | null;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [view, setView] = useState<DrawerView>('overview');

  const openProfile = () => {
    if (userId) window.open(ROUTES.employeeDetail(userId), '_blank', 'noopener');
  };

  // Reset to overview whenever a different member opens
  const handleOpenChange = (v: boolean) => {
    if (!v) setView('overview');
    onOpenChange(v);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="w-full sm:min-w-1/2 overflow-y-auto p-0 bg-white">
        <SheetHeader className="px-5 pt-5 pb-0">
          <SheetTitle className="sr-only">Team member detail</SheetTitle>
          <SheetDescription className="sr-only">{member ? `Operational snapshot for ${member.name}` : 'Loading team member'}</SheetDescription>
        </SheetHeader>
        <div className="px-5 pb-8 pt-2">
          {!member ? (
            loading ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3"><Skeleton className="size-16 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-52" /></div></div>
                <Skeleton className="h-20 rounded-xl" /><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" />
              </div>
            ) : (
              <EmptyState icon={<AlertCircle className="size-6" />} title="Member not found" description="This team member could not be loaded." />
            )
          ) : view === 'overview' ? (
            <Overview m={member} onOpenProfile={openProfile} onView={setView} />
          ) : view === 'assets' ? (
            <AssetsSection userId={member.id} onBack={() => setView('overview')} />
          ) : (
            <TasksSection userId={member.id} onBack={() => setView('overview')} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
