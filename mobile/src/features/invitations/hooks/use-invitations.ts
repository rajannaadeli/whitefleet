import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { acceptInvitation, declineInvitation, getInvitationReview } from '@/src/api/endpoints/invitations';

export function useInvitationReviewQuery(invitationId: number | null) {
  return useQuery({
    queryKey: ['invitation-review', invitationId],
    queryFn: () => getInvitationReview(invitationId!),
    enabled: invitationId != null,
  });
}

export function useAcceptInvitationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: number) => acceptInvitation(invitationId),
    onSuccess: () => {
      // Work context refetches so the new membership appears immediately
      void queryClient.invalidateQueries({ queryKey: ['employee-work-context'] });
    },
  });
}

export function useDeclineInvitationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ invitationId, reason }: { invitationId: number; reason?: string }) =>
      declineInvitation(invitationId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['employee-work-context'] });
    },
  });
}
