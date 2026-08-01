import { useQuery } from '@tanstack/react-query';

import { getCalendarEvents, getMyRosterSchedule } from '@/src/api/endpoints/schedule';
import { useActiveCompany } from '@/src/providers/active-company';

/** Derives the Monday of a week offset from today (0 = this week, 1 = next, -1 = last). */
export function weekBounds(offset: number): { dateFrom: string; dateTo: string } {
  const now = new Date();
  const dow = now.getUTCDay(); // 0 = Sunday
  const daysToMon = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() + daysToMon + offset * 7);
  monday.setUTCHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { dateFrom: fmt(monday), dateTo: fmt(sunday) };
}

export function useMyScheduleQuery(weekOffset: number) {
  const { activeCompanyId } = useActiveCompany();
  const { dateFrom, dateTo } = weekBounds(weekOffset);
  return useQuery({
    queryKey: ['roster-schedule', activeCompanyId, dateFrom, dateTo],
    queryFn: () => getMyRosterSchedule(dateFrom, dateTo),
    enabled: !!activeCompanyId,
  });
}

export function useCalendarEventsQuery(weekOffset: number) {
  const { activeCompanyId } = useActiveCompany();
  const { dateFrom, dateTo } = weekBounds(weekOffset);
  return useQuery({
    queryKey: ['calendar-events', activeCompanyId, dateFrom, dateTo],
    queryFn: () => getCalendarEvents(dateFrom, dateTo),
    enabled: !!activeCompanyId,
  });
}
