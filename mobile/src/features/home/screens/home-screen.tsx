import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { Text } from '@/components/ui/text';
import { CompanyChip } from '@/src/features/company/components/company-switcher';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { GreetingHeader } from '@/src/features/home/components/greeting-header';
import { HomeHero, HomeHeroSkeleton } from '@/src/features/home/components/home-hero';
import { RostersSection } from '@/src/features/home/components/rosters-section';
import { WalletPrompts } from '@/src/features/home/components/wallet-prompts';
import { useAttendanceStatusQuery } from '@/src/features/home/hooks/use-attendance-status';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useActiveCompany } from '@/src/providers/active-company';

/** Banner pointing a new worker at the invitations they can accept. */
function InviteBanner({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-brand/30 bg-brand/10 p-4 active:opacity-90">
      <Ionicons name="mail-unread-outline" size={22} color="hsl(var(--brand))" />
      <View className="flex-1">
        <Text className="font-semibold">
          {count} pending invitation{count > 1 ? 's' : ''}
        </Text>
        <Text variant="muted" className="text-sm">
          Tap to review and accept.
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}

/**
 * ★ TODAY — the hub (the one screen that earns hub status). Greeting, active
 * company, the clock-status hero (loudest element), invitations, and the
 * worker's clockable rosters. Four states on the company-scoped attendance
 * query. Real data only.
 */
export function HomeScreen() {
  const router = useRouter();
  const { open: openCompanySwitcher } = useCompanySwitcher();
  const { activeCompanyId } = useActiveCompany();
  const work = useWorkContextQuery();
  const attendance = useAttendanceStatusQuery();

  const memberships = Array.isArray(work.data?.memberships) ? work.data!.memberships : [];
  const pending = Array.isArray(work.data?.pendingInvitations) ? work.data!.pendingInvitations : [];

  return (
    <ScreenContainer
      refreshing={attendance.isRefetching || work.isRefetching}
      onRefresh={() => {
        void work.refetch();
        void attendance.refetch();
      }}>
      <GreetingHeader />

      {/* Brand-new worker: no company yet — onboard toward invitations. */}
      {!work.isPending && memberships.length === 0 ? (
        pending.length > 0 ? (
          <EmptyState
            icon="mail-unread-outline"
            title="You’ve been invited"
            message="Accept an invitation to join your first company and start working."
            actionLabel="View invitations"
            onAction={() => router.push('/invitations')}
          />
        ) : (
          <EmptyState
            icon="business-outline"
            title="No company yet"
            message="When your employer invites you, it’ll appear here so you can join."
          />
        )
      ) : (
        <>
          <CompanyChip />

          {pending.length > 0 ? (
            <InviteBanner count={pending.length} onPress={() => router.push('/invitations')} />
          ) : null}

          {/* ── Four states on the company-scoped attendance query ── */}
          {!activeCompanyId ? (
            <EmptyState
              icon="business-outline"
              title="No company selected"
              message="Pick a company to see your day."
              actionLabel="Choose company"
              onAction={openCompanySwitcher}
            />
          ) : attendance.isPending ? (
            <HomeHeroSkeleton />
          ) : attendance.isError ? (
            <ErrorState error={attendance.error} onRetry={() => attendance.refetch()} />
          ) : attendance.data ? (
            <>
              <HomeHero status={attendance.data} />
              {!attendance.data.isClockedIn ? <RostersSection rosters={attendance.data.rosters} /> : null}
            </>
          ) : (
            <EmptyState icon="time-outline" title="Nothing scheduled" message="No attendance info for today yet." />
          )}

          {/* Wallet / compliance nudges — renders only when something needs doing. */}
          <WalletPrompts />
        </>
      )}
    </ScreenContainer>
  );
}
