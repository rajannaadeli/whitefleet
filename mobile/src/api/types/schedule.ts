/**
 * GET /api/resource-center/roster-schedule
 *   ?companyId=&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&userId=me
 *
 * With userId=me the server returns only the authenticated worker's rows.
 * shifts[i] is the shift code for days[i] (e.g. 'D', 'N', 'OFF', null).
 */
export interface RosterShiftTimes {
  dayStart: string | null;
  dayEnd: string | null;
  nightStart: string | null;
  nightEnd: string | null;
}

export interface RosterWorkerRow {
  userId: string;
  name: string;
  profilePhoto: string | null;
  rosterName: string;
  shifts: (string | null)[];
  shiftTimes: RosterShiftTimes;
}

export interface RosterSchedule {
  days: string[];
  workers: RosterWorkerRow[];
}

/**
 * GET /api/calendar/events?companyId=&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 */
export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  location: string | null;
  type: string;
  all_day: boolean;
}
