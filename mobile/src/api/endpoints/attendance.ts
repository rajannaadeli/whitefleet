import { apiRequest } from '@/src/api/client';
import type {
  AttendanceStatus,
  CheckInResult,
  CheckOutResult,
  ClockInput,
} from '@/src/api/types/attendance';

/**
 * Today's clock status + the rosters this worker may clock into, scoped to the
 * active company. The client appends ?companyId automatically (scoped default).
 */
export function getAttendanceStatus() {
  return apiRequest<AttendanceStatus>('/api/auth/attendance-status');
}

/** GPS check-in. companyId travels in the body (server reads body, not query). */
export function checkIn(input: ClockInput) {
  return apiRequest<CheckInResult>('/api/auth/mobile-attendance-check-in', {
    method: 'POST',
    body: input,
    scoped: false,
  });
}

/** GPS check-out. */
export function checkOut(input: ClockInput) {
  return apiRequest<CheckOutResult>('/api/auth/mobile-attendance-check-out', {
    method: 'POST',
    body: input,
    scoped: false,
  });
}
