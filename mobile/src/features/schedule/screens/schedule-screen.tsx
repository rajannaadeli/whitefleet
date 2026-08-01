import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import type { CalendarEvent, RosterShiftTimes } from '@/src/api/types/schedule';
import {
  useCalendarEventsQuery,
  useMyScheduleQuery,
  weekBounds,
} from '@/src/features/schedule/hooks/use-schedule';
import { useActiveCompany } from '@/src/providers/active-company';

// ─── Shift code normalisation ─────────────────────────────────────────────────

type ShiftKind = 'day' | 'night' | 'off' | 'other';

interface NormalisedShift {
  kind: ShiftKind;
  label: string;
}

function normaliseShift(code: string | null | undefined): NormalisedShift {
  const c = (code ?? '').toUpperCase().trim();
  if (!c || c === 'OFF' || c === 'RDO' || c === 'X') return { kind: 'off', label: c || 'Off' };
  if (c === 'D' || c === 'DAY' || c === 'AM') return { kind: 'day', label: 'Day' };
  if (c === 'N' || c === 'NIGHT' || c === 'PM' || c === 'ND') return { kind: 'night', label: 'Night' };
  return { kind: 'other', label: c };
}

const SHIFT_STYLES: Record<ShiftKind, { bg: string; text: string }> = {
  day:   { bg: 'bg-amber-100',  text: 'text-amber-800' },
  night: { bg: 'bg-indigo-100', text: 'text-indigo-800' },
  off:   { bg: 'bg-muted',      text: 'text-muted-foreground' },
  other: { bg: 'bg-brand/10',   text: 'text-brand' },
};

function formatShiftTime(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  const parts = [start, end].filter(Boolean);
  return parts.join(' – ');
}

// ─── Date helpers ─────────────────────────────────────────────────────────────

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseUTC(iso: string): Date {
  // Parse YYYY-MM-DD as UTC midnight to avoid timezone drift
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatWeekHeader(dateFrom: string, dateTo: string): string {
  const from = parseUTC(dateFrom);
  const to = parseUTC(dateTo);
  const fromStr = `${from.getUTCDate()} ${MONTH_NAMES[from.getUTCMonth()]}`;
  const toStr = `${to.getUTCDate()} ${MONTH_NAMES[to.getUTCMonth()]}`;
  const year = to.getUTCFullYear();
  return `${fromStr} – ${toStr} ${year}`;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function WeekPager({
  offset,
  onPrev,
  onNext,
  dateFrom,
  dateTo,
}: {
  offset: number;
  onPrev: () => void;
  onNext: () => void;
  dateFrom: string;
  dateTo: string;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <Pressable
        onPress={onPrev}
        className="h-9 w-9 items-center justify-center rounded-full active:bg-muted"
        accessibilityLabel="Previous week">
        <Ionicons name="chevron-back" size={20} color="hsl(var(--text-muted))" />
      </Pressable>

      <View className="items-center gap-0.5">
        <Text className="text-sm font-semibold">{formatWeekHeader(dateFrom, dateTo)}</Text>
        {offset === 0 && (
          <Text variant="muted" className="text-xs">
            This week
          </Text>
        )}
        {offset === 1 && (
          <Text variant="muted" className="text-xs">
            Next week
          </Text>
        )}
        {offset === -1 && (
          <Text variant="muted" className="text-xs">
            Last week
          </Text>
        )}
      </View>

      <Pressable
        onPress={onNext}
        className="h-9 w-9 items-center justify-center rounded-full active:bg-muted"
        accessibilityLabel="Next week">
        <Ionicons name="chevron-forward" size={20} color="hsl(var(--text-muted))" />
      </Pressable>
    </View>
  );
}

function ShiftBadge({ shift }: { shift: NormalisedShift }) {
  const s = SHIFT_STYLES[shift.kind];
  return (
    <View className={`rounded-full px-2.5 py-1 ${s.bg}`}>
      <Text className={`text-xs font-semibold ${s.text}`}>{shift.label}</Text>
    </View>
  );
}

function EventChip({ event }: { event: CalendarEvent }) {
  return (
    <View className="flex-row items-center gap-1 rounded-md bg-brand/10 px-2 py-0.5">
      <Ionicons name="calendar-outline" size={10} color="hsl(var(--brand))" />
      <Text className="text-xs text-brand" numberOfLines={1}>
        {event.title}
      </Text>
    </View>
  );
}

interface DayRowProps {
  dateISO: string;
  shiftCode: string | null;
  shiftTimes: RosterShiftTimes | null;
  rosterName: string | null;
  events: CalendarEvent[];
  isToday: boolean;
}

function DayRow({ dateISO, shiftCode, shiftTimes, rosterName, events, isToday }: DayRowProps) {
  const date = parseUTC(dateISO);
  const dayName = DAY_NAMES[date.getUTCDay()];
  const dayNum = date.getUTCDate();
  const shift = normaliseShift(shiftCode);

  const timeStr =
    shift.kind === 'day'
      ? formatShiftTime(shiftTimes?.dayStart ?? null, shiftTimes?.dayEnd ?? null)
      : shift.kind === 'night'
        ? formatShiftTime(shiftTimes?.nightStart ?? null, shiftTimes?.nightEnd ?? null)
        : null;

  return (
    <View
      className={`rounded-card border px-4 py-3 ${
        isToday ? 'border-brand bg-brand/5' : 'border-border bg-card'
      }`}>
      <View className="flex-row items-center gap-3">
        {/* Date column */}
        <View className="w-12 items-center">
          <Text
            variant="muted"
            className={`text-xs font-medium uppercase tracking-wide ${isToday ? 'text-brand' : ''}`}>
            {dayName}
          </Text>
          <Text
            className={`text-lg font-bold leading-tight ${isToday ? 'text-brand' : 'text-foreground'}`}>
            {dayNum}
          </Text>
        </View>

        {/* Divider */}
        <View className={`h-full w-px self-stretch ${isToday ? 'bg-brand/30' : 'bg-border'}`} />

        {/* Shift info */}
        <View className="flex-1 gap-1.5">
          <View className="flex-row items-center gap-2">
            <ShiftBadge shift={shift} />
            {timeStr ? (
              <Text variant="muted" className="text-xs">
                {timeStr}
              </Text>
            ) : null}
          </View>

          {rosterName && shift.kind !== 'off' ? (
            <Text variant="muted" className="text-xs" numberOfLines={1}>
              {rosterName}
            </Text>
          ) : null}

          {events.length > 0 ? (
            <View className="flex-row flex-wrap gap-1 pt-0.5">
              {events.map((e) => (
                <EventChip key={e.id} event={e} />
              ))}
            </View>
          ) : null}
        </View>

        {isToday ? (
          <View className="h-2 w-2 rounded-full bg-brand" />
        ) : null}
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export function ScheduleScreen() {
  const [weekOffset, setWeekOffset] = useState(0);
  const { activeCompanyId } = useActiveCompany();
  const { dateFrom, dateTo } = weekBounds(weekOffset);

  const schedule = useMyScheduleQuery(weekOffset);
  const events = useCalendarEventsQuery(weekOffset);

  const today = todayISO();
  const days = Array.isArray(schedule.data?.days) ? schedule.data!.days : [];
  // With userId=me there is at most one worker row (the authenticated user)
  const myRow = Array.isArray(schedule.data?.workers) ? schedule.data!.workers[0] ?? null : null;
  const calendarEvents = Array.isArray(events.data) ? events.data : [];

  // Build a map from date → events on that date
  const eventsByDate = new Map<string, CalendarEvent[]>();
  calendarEvents.forEach((e) => {
    const key = e.start_date.slice(0, 10);
    const existing = eventsByDate.get(key) ?? [];
    existing.push(e);
    eventsByDate.set(key, existing);
  });

  const isLoading = schedule.isPending;
  const isError = schedule.isError && !schedule.data;

  return (
    <ScreenContainer
      refreshing={schedule.isRefetching}
      onRefresh={() => {
        void schedule.refetch();
        void events.refetch();
      }}>
      {!activeCompanyId ? (
        <EmptyState
          icon="business-outline"
          title="No company selected"
          message="Select a company to see your schedule."
        />
      ) : (
        <>
          <WeekPager
            offset={weekOffset}
            onPrev={() => setWeekOffset((o) => o - 1)}
            onNext={() => setWeekOffset((o) => o + 1)}
            dateFrom={dateFrom}
            dateTo={dateTo}
          />

          {isLoading ? (
            <LoadingState rows={7} />
          ) : isError ? (
            <ErrorState error={schedule.error} onRetry={() => schedule.refetch()} />
          ) : days.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No roster assigned"
              message="You haven't been assigned to a roster yet. Contact your manager."
            />
          ) : (
            <View className="gap-2">
              {days.map((dateISO, i) => (
                <DayRow
                  key={dateISO}
                  dateISO={dateISO}
                  shiftCode={myRow ? (myRow.shifts[i] ?? null) : null}
                  shiftTimes={myRow ? myRow.shiftTimes : null}
                  rosterName={myRow ? myRow.rosterName : null}
                  events={eventsByDate.get(dateISO) ?? []}
                  isToday={dateISO === today}
                />
              ))}
            </View>
          )}
        </>
      )}
    </ScreenContainer>
  );
}
