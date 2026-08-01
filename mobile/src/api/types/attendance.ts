/**
 * GET /api/auth/attendance-status?companyId=  (company-scoped; 400 without companyId)
 * Source of truth: server/src/modules/auth/auth.controller.ts (route ~L444)
 * Captured payload: api-samples/attendance-status.json
 */
export interface AttendanceRoster {
  id: string;
  name: string;
  hasGeofence: boolean;
}

export interface AttendanceStatus {
  rosters: AttendanceRoster[];
  hasRosterAssignment: boolean;
  isClockedIn: boolean;
  isClockedOut: boolean;
  checkInTime: string | null; // ISO
  checkOutTime: string | null; // ISO
  rosterId: string | null;
  rosterName: string | null;
  attendanceId: number | null;
}

/**
 * POST /api/auth/mobile-attendance-check-in and -check-out.
 * Source: server/src/modules/auth/auth.service.ts (mobileAttendanceCheckIn/Out).
 * Geofence failures return 400 with `code: 'OUTSIDE_GEOFENCE'` in the envelope.
 */
export interface ClockInput {
  companyId: string;
  rosterId?: string | null;
  lat: number;
  lng: number;
}

export interface CheckInResult {
  ok: true;
  attendanceId: number;
  rosterId: string;
  geofenceEnforced: boolean;
}

export interface CheckOutResult {
  ok: true;
  attendanceId: number;
  rosterId: string;
}

export const OUTSIDE_GEOFENCE = 'OUTSIDE_GEOFENCE';
