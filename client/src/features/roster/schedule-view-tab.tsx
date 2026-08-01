import { useState, useMemo } from 'react';
import {
  startOfWeek, endOfWeek, addWeeks, format, parseISO,
} from 'date-fns';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useCompany } from '@/hooks/use-company';
import { useApiQuery } from '@/hooks/use-api';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/empty-state';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ScheduleWorker {
  userId: string;
  name: string;
  profilePhoto: string | null;
  rosterName: string;
  shifts: (string | null)[];
  shiftTimes: {
    dayStart: string | null;
    dayEnd: string | null;
    nightStart: string | null;
    nightEnd: string | null;
  };
}

interface ScheduleData {
  days: string[];
  workers: ScheduleWorker[];
}

// ─── Shift cell ───────────────────────────────────────────────────────────────

const SHIFT_STYLE: Record<string, { cell: string; label: string }> = {
  D: { cell: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: 'Day' },
  N: { cell: 'bg-blue-100 text-blue-800 border-blue-200',          label: 'Night' },
  S: { cell: 'bg-amber-100 text-amber-800 border-amber-200',       label: 'Split' },
  O: { cell: 'bg-slate-100 text-slate-500 border-slate-200',       label: 'Off' },
};

function ShiftCell({ shift, isToday }: { shift: string | null; isToday: boolean }) {
  if (!shift) {
    return (
      <div className={`flex items-center justify-center h-10 rounded border text-xs text-muted-foreground bg-muted/30 ${isToday ? 'ring-1 ring-primary/30' : ''}`}>
        —
      </div>
    );
  }
  const s = SHIFT_STYLE[shift] ?? { cell: 'bg-slate-100 text-slate-500 border-slate-200', label: shift };
  return (
    <div
      className={`flex items-center justify-center h-10 rounded border text-xs font-bold ${s.cell} ${isToday ? 'ring-2 ring-primary/40' : ''}`}
      title={s.label}
    >
      {shift}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ScheduleViewTab() {
  const { api } = useAuth();
  const { companyId } = useCompany();
  const [weekOffset, setWeekOffset] = useState(0);

  const weekStart = useMemo(() => {
    const base = addWeeks(startOfWeek(new Date(), { weekStartsOn: 1 }), weekOffset);
    return base;
  }, [weekOffset]);

  const weekEnd = useMemo(() => endOfWeek(weekStart, { weekStartsOn: 1 }), [weekStart]);

  const dateFrom = format(weekStart, 'yyyy-MM-dd');
  const dateTo   = format(weekEnd,   'yyyy-MM-dd');

  const url = `/api/resource-center/roster-schedule?companyId=${companyId}&dateFrom=${dateFrom}&dateTo=${dateTo}`;
  const { data, loading } = useApiQuery<ScheduleData>(api, url);

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const days = data?.days ?? [];
  const workers = data?.workers ?? [];

  return (
    <div className="space-y-4">
      {/* Week navigation */}
      <div className="flex items-center justify-between gap-4">
        <Button variant="outline" size="icon" className="size-8" onClick={() => setWeekOffset((o) => o - 1)}>
          <ChevronLeft className="size-4" />
        </Button>
        <span className="text-sm font-medium text-center">
          {format(weekStart, 'd MMM')} – {format(weekEnd, 'd MMM yyyy')}
        </span>
        <Button variant="outline" size="icon" className="size-8" onClick={() => setWeekOffset((o) => o + 1)}>
          <ChevronRight className="size-4" />
        </Button>
        <Button variant="ghost" size="sm" className="text-xs ml-auto" onClick={() => setWeekOffset(0)}>
          This Week
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      ) : workers.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-6" />}
          title="No schedule data"
          description="Assign workers to roster templates to see their projected schedule here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="min-w-full text-sm">
            {/* Header row — day labels */}
            <thead>
              <tr className="border-b bg-muted/20">
                <th className="text-left px-4 py-2.5 font-medium text-muted-foreground text-xs w-[180px] sticky left-0 bg-muted/20 z-10">
                  Worker
                </th>
                {days.map((day) => {
                  const d = parseISO(day);
                  const isToday = day === todayStr;
                  return (
                    <th
                      key={day}
                      className={`px-1.5 py-2 text-center min-w-[56px] ${isToday ? 'text-primary font-bold' : 'text-muted-foreground font-medium'} text-xs`}
                    >
                      <div>{format(d, 'EEE')}</div>
                      <div className={`mt-0.5 text-sm font-bold ${isToday ? 'text-primary' : 'text-foreground'}`}>{format(d, 'd')}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y">
              {workers.map((w, wi) => (
                <tr key={`${w.userId}-${wi}`} className="hover:bg-muted/10 transition-colors">
                  {/* Worker name column — sticky */}
                  <td className="px-4 py-2 sticky left-0 bg-card z-10">
                    <div className="flex items-center gap-2">
                      <Avatar className="size-7 shrink-0">
                        <AvatarImage src={w.profilePhoto ?? undefined} />
                        <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                          {w.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{w.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{w.rosterName}</p>
                      </div>
                    </div>
                  </td>
                  {/* Shift cells */}
                  {w.shifts.map((shift, si) => (
                    <td key={si} className="px-1 py-1.5">
                      <ShiftCell shift={shift} isToday={days[si] === todayStr} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-t text-xs text-muted-foreground bg-muted/10">
            <span className="font-medium">Legend:</span>
            {Object.entries(SHIFT_STYLE).map(([key, val]) => (
              <span key={key} className="flex items-center gap-1">
                <span className={`inline-flex size-5 items-center justify-center rounded border text-[10px] font-bold ${val.cell}`}>{key}</span>
                {val.label}
              </span>
            ))}
            <span className="ml-auto text-[10px]">{workers.length} worker{workers.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      )}
    </div>
  );
}
