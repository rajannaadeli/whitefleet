import { apiRequest } from '@/src/api/client';
import type { CalendarEvent, RosterSchedule } from '@/src/api/types/schedule';

/** Worker's own shift pattern for the given date range. Uses ?userId=me server-side. */
export function getMyRosterSchedule(dateFrom: string, dateTo: string) {
  return apiRequest<RosterSchedule>('/api/resource-center/roster-schedule', {
    query: { dateFrom, dateTo, userId: 'me' },
  });
}

/** Company calendar events (meetings, milestones) for the given date range. */
export function getCalendarEvents(startDate: string, endDate: string) {
  return apiRequest<CalendarEvent[]>('/api/calendar/events', {
    query: { startDate, endDate },
  });
}
