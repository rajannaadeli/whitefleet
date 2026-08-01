import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { UserAvatar } from '@/src/components/user-avatar';
import { Text } from '@/components/ui/text';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export default function InvitationsScreen() {
  const router = useRouter();
  const work = useWorkContextQuery();
  const invites = Array.isArray(work.data?.pendingInvitations) ? work.data!.pendingInvitations : [];

  return (
    <ScreenContainer refreshing={work.isRefetching} onRefresh={() => work.refetch()}>
      {work.isPending ? (
        <LoadingState rows={2} />
      ) : work.isError ? (
        <ErrorState error={work.error} onRetry={() => work.refetch()} />
      ) : invites.length === 0 ? (
        <EmptyState
          icon="mail-open-outline"
          title="No invitations"
          message="When a company invites you, it'll show up here to review and accept."
        />
      ) : (
        <View className="gap-3">
          {invites.map((inv) => {
            const days = daysUntil(inv.expiresAt);
            const expiring = days !== null && days <= 7 && days > 0;
            const expiryLabel =
              days === null ? null
              : days <= 0 ? 'Expired'
              : days === 1 ? 'Expires tomorrow'
              : `Expires in ${days} days`;

            return (
              <Pressable
                key={inv.invitationId}
                onPress={() =>
                  router.push({
                    pathname: '/invitation-review',
                    params: { invitationId: String(inv.invitationId) },
                  })
                }
                accessibilityRole="button"
                className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80"
              >
                <UserAvatar name={inv.companyName} uri={inv.logo} size={44} />
                <View className="flex-1 gap-0.5">
                  <Text className="text-base font-semibold" numberOfLines={1}>
                    {inv.companyName || 'A company'}
                  </Text>
                  <Text variant="muted" className="text-sm">
                    Tap to review and respond
                  </Text>
                  {expiryLabel ? (
                    <Text className={`text-xs font-medium ${expiring ? 'text-warning' : 'text-muted-foreground'}`}>
                      {expiryLabel}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}
