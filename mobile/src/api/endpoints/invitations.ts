import { apiRequest } from '@/src/api/client';
import type { InvitationReview } from '@/src/api/types/invitations';

/** Full invitation detail — shown on the review screen before the worker accepts/declines. */
export function getInvitationReview(invitationId: number) {
  return apiRequest<InvitationReview>(`/api/auth/invitation/${invitationId}`, { scoped: false });
}

/** Accept a company invitation. */
export function acceptInvitation(invitationId: number) {
  return apiRequest<{ success: boolean }>('/api/auth/accept-company-invitation', {
    method: 'POST',
    scoped: false,
    body: { invitationId },
  });
}

/** Decline a company invitation, optionally with a reason. */
export function declineInvitation(invitationId: number, reason?: string) {
  return apiRequest<{ success: boolean }>('/api/auth/decline-company-invitation', {
    method: 'POST',
    scoped: false,
    body: { invitationId, reason: reason?.trim() || undefined },
  });
}
