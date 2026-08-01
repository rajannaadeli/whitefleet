import { useState } from 'react';
import { format, subDays, addDays, isToday, parseISO } from 'date-fns';
import {
  Users, RefreshCw, ChevronLeft, ChevronRight, CalendarDays,
  MapPin, Clock, X, Timer, CheckCircle2, AlertCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { useApiQuery } from '@/hooks/use-api';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useDepartmentScope } from '@/hooks/use-department-scope';
import { DepartmentFilter } from '@/components/shared/department-filter';

// ─── Types ────────────────────────────────────────────────────────────────────

interface WorkerAttendance {
  userId: string;
  name: string;
  email: string;
  profilePhoto: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInLat: number | null;
  checkInLng: number | null;
  status: 'clocked_in' | 'completed' | 'not_in';
  totalDurationMinutes: number | null;
  sessionsCount: number;
}


interface AttendanceSession {
  id: number;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInLat: number | null;
  checkInLng: number | null;
  checkOutLat: number | null;
  checkOutLng: number | null;
  rosterName: string | null;
  status: 'clocked_in' | 'completed' | 'not_in';
  durationMinutes: number | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// ─── Date Navigator ───────────────────────────────────────────────────────────

function DateNavigator({ date, onChange }: { date: Date; onChange: (d: Date) => void }) {
  const today = new Date();
  const isCurrentDay = isToday(date);
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" className="size-8" onClick={() => onChange(subDays(date, 1))}>
        <ChevronLeft className="size-4" />
      </Button>
      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-card text-sm font-medium min-w-[170px] justify-center">
        <CalendarDays className="size-3.5 text-muted-foreground" />
        {isCurrentDay ? `Today · ${format(date, 'd MMM yyyy')}` : format(date, 'EEE, d MMM yyyy')}
      </div>
      <Button variant="outline" size="icon" className="size-8" onClick={() => onChange(addDays(date, 1))} disabled={isCurrentDay}>
        <ChevronRight className="size-4" />
      </Button>
      {!isCurrentDay && (
        <Button variant="ghost" size="sm" className="text-xs" onClick={() => onChange(today)}>Today</Button>
      )}
    </div>
  );
}

// ─── Worker Sessions Drawer ───────────────────────────────────────────────────

const statusCfg = {
  clocked_in: { label: 'Active',     badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: <Timer    className="size-3 text-emerald-600" /> },
  completed:  { label: 'Completed',  badge: 'bg-primary/10  text-primary border-primary/20',      icon: <CheckCircle2 className="size-3 text-primary" /> },
  not_in:     { label: 'Not In',     badge: 'bg-slate-100   text-slate-500 border-slate-200',     icon: <AlertCircle  className="size-3 text-slate-400" /> },
};

function WorkerSessionsDrawer({
  worker,
  companyId,
  defaultDate,
  onClose,
}: {
  worker: WorkerAttendance;
  companyId: string;
  defaultDate: Date;
  onClose: () => void;
}) {
  const { api } = useAuth();
  const [drawerDate, setDrawerDate] = useState(defaultDate);
  const dateStr = format(drawerDate, 'yyyy-MM-dd');

  const { data, loading } = useApiQuery<AttendanceSession[]>(
    api,
    `/api/auth/worker-attendance-sessions?userId=${worker.userId}&companyId=${companyId}&date=${dateStr}`,
  );
  const sessions: AttendanceSession[] = Array.isArray(data) ? data : [];

  const totalMinutes = sessions.reduce((sum, s) => sum + (s.durationMinutes ?? 0), 0);
  const hasOpen = sessions.some((s) => s.status === 'clocked_in');

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="flex-1 bg-black/40" onClick={onClose} />

      {/* Panel */}
      <div className="w-full max-w-sm bg-background border-l shadow-2xl flex flex-col h-full">
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                {worker.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-semibold text-sm">{worker.name}</p>
              <p className="text-xs text-muted-foreground truncate max-w-[180px]">{worker.email}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted text-muted-foreground">
            <X className="size-4" />
          </button>
        </div>

        {/* Date picker */}
        <div className="px-5 py-3 border-b shrink-0">
          <DateNavigator date={drawerDate} onChange={setDrawerDate} />
        </div>

        {/* Sessions list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Clock className="size-8 text-muted-foreground mb-3 opacity-40" />
              <p className="font-medium text-sm">No sessions</p>
              <p className="text-xs text-muted-foreground mt-1">No attendance records for this date.</p>
            </div>
          ) : (
            <>
              {/* Summary row */}
              <div className="rounded-xl border bg-muted/40 p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Total time worked</p>
                  <p className="text-lg font-bold tabular-nums">
                    {totalMinutes > 0 ? formatDuration(totalMinutes) : '—'}
                    {hasOpen && <span className="text-xs font-normal text-emerald-600 ml-1">(active)</span>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">Sessions</p>
                  <p className="text-lg font-bold">{sessions.length}</p>
                </div>
              </div>

              {/* Individual sessions */}
              {sessions.map((s, idx) => {
                const cfg = statusCfg[s.status];
                return (
                  <div key={s.id} className="rounded-xl border bg-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Session {idx + 1}{s.rosterName ? ` · ${s.rosterName}` : ''}
                      </p>
                      <Badge variant="outline" className={`text-xs ${cfg.badge}`}>
                        {cfg.icon}
                        <span className="ml-1">{cfg.label}</span>
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-medium">Clock In</p>
                        <p className="font-semibold tabular-nums">
                          {s.checkInTime ? format(parseISO(s.checkInTime), 'HH:mm') : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase font-medium">Clock Out</p>
                        <p className="font-semibold tabular-nums">
                          {s.checkOutTime ? format(parseISO(s.checkOutTime), 'HH:mm') : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t">
                      <p className="text-sm font-semibold text-primary">
                        {s.durationMinutes != null ? formatDuration(s.durationMinutes) : '—'}
                      </p>
                      {s.checkInLat != null && s.checkInLng != null && (
                        <a
                          href={`https://www.google.com/maps?q=${s.checkInLat},${s.checkInLng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                        >
                          <MapPin className="size-3" /> View location
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Mobile-Only Info Banner ──────────────────────────────────────────────────

// function MobileOnlyBanner() {
//   return (
//     <Card className="border-blue-200 bg-blue-50">
//       <CardContent className="flex items-start gap-4 pt-5 pb-5">
//         <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-100">
//           <Smartphone className="size-5 text-blue-600" />
//         </div>
//         <div>
//           <p className="font-semibold text-blue-900">Clock In / Out on the mobile app</p>
//           <p className="text-sm text-blue-700 mt-0.5">
//             For security and GPS accuracy, clocking in and out is only available on the WhiteFleet
//             mobile app. Click any worker below to see their full session history.
//           </p>
//         </div>
//       </CardContent>
//     </Card>
//   );
// }

// ─── Main Page ────────────────────────────────────────────────────────────────

const listStatusConfig = {
  clocked_in: { label: 'Clocked In', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500 animate-pulse' },
  completed:  { label: 'Completed',  badge: 'bg-primary/10 text-primary border-primary/20',       dot: 'bg-primary' },
  not_in:     { label: 'Not In',     badge: 'bg-slate-100 text-slate-500 border-slate-200',        dot: 'bg-slate-300' },
};

export function ClockInOutPage() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [drawerWorker, setDrawerWorker] = useState<WorkerAttendance | null>(null);

  const dateStr = format(selectedDate, 'yyyy-MM-dd');

  const deptScope = useDepartmentScope();

  const { data, loading, refetch } = useApiQuery<WorkerAttendance[]>(
    api,
    companyId ? `/api/auth/team-attendance-today?companyId=${companyId}&date=${dateStr}${deptScope.deptQueryParam}` : null,
  );
  const workers: WorkerAttendance[] = Array.isArray(data) ? data : [];

  const clockedIn = workers.filter((w) => w.status === 'clocked_in');
  const completed = workers.filter((w) => w.status === 'completed');
  const notIn     = workers.filter((w) => w.status === 'not_in');

  return (
    <div className="space-y-3 pb-10">
      <PageHeader title="Attendance" description="Monitor team attendance. Click a worker to see their full session history." />

      {/* <MobileOnlyBanner /> */}

      {/* Date + controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DateNavigator date={selectedDate} onChange={setSelectedDate} />
        <DepartmentFilter
          departments={deptScope.departments}
          value={deptScope.selectedDeptId}
          onChange={deptScope.setSelectedDeptId}
          show={deptScope.showDeptFilter}
        />
        <Button size="sm" variant="ghost" onClick={() => refetch()} className="text-xs gap-1.5 text-muted-foreground">
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>

      {/* Summary cards */}
      {!loading && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Clocked In', count: clockedIn.length, className: 'border-emerald-200 bg-emerald-50' },
            { label: 'Completed',  count: completed.length, className: 'border-primary/20 bg-primary/5'   },
            { label: 'Not In',     count: notIn.length,     className: '' },
          ].map((s) => (
            <Card key={s.label} className={s.className + " pt-2 pb-2"}>
              <CardContent className="text-center flex gap-2 items-center">
                <p className="text-sm font-bold">{s.count}</p>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
        </div>
      ) : workers.length === 0 ? (
        <EmptyState icon={<Users className="size-6" />} title="No workers found" description="No active workers in your company." />
      ) : (
        <div className="space-y-2">
          {workers.map((w) => {
            const cfg = listStatusConfig[w.status];
            const initials = w.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
            return (
              <button
                key={w.userId}
                className="w-full flex items-center gap-3 rounded-xl border bg-card p-3 hover:border-zinc-300/70 hover:bg-muted/5 transition-all text-left cursor-pointer"
                onClick={() => setDrawerWorker(w)}
              >
                <Avatar className="size-9 shrink-0">
                  <AvatarFallback className="text-xs bg-primary/10 text-primary">{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{w.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{w.email}</p>
                </div>
                {/* Total duration + session count */}
                {w.totalDurationMinutes != null && (
                  <div className="text-right text-xs text-muted-foreground hidden sm:block">
                    <p className="font-semibold text-foreground">{formatDuration(w.totalDurationMinutes)}</p>
                    {w.sessionsCount > 1 && (
                      <p>{w.sessionsCount} sessions</p>
                    )}
                    {w.checkInTime && (
                      <p className="flex items-center justify-end gap-0.5 mt-0.5">
                        <Clock className="size-3" />
                        {format(parseISO(w.checkInTime), 'HH:mm')}
                        {w.checkOutTime && ` – ${format(parseISO(w.checkOutTime), 'HH:mm')}`}
                      </p>
                    )}
                  </div>
                )}
                {w.checkInLat != null && w.checkInLng != null && (
                  <MapPin className="size-4 text-muted-foreground hidden sm:block shrink-0" />
                )}
                <Badge variant="outline" className={`shrink-0 text-xs ${cfg.badge}`}>
                  <span className={`mr-1.5 size-1.5 rounded-full inline-block ${cfg.dot}`} />
                  {cfg.label}
                </Badge>
              </button>
            );
          })}
        </div>
      )}

      {/* Worker detail drawer */}
      {drawerWorker && companyId && (
        <WorkerSessionsDrawer
          worker={drawerWorker}
          companyId={companyId}
          defaultDate={selectedDate}
          onClose={() => setDrawerWorker(null)}
        />
      )}
    </div>
  );
}
