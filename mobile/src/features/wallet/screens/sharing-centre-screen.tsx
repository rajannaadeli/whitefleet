import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useGrantsQuery } from '@/src/features/wallet/hooks/use-wallet';

/** Sharing centre: every company the worker belongs to + what they can see. */
export default function SharingCentreScreen() {
  const router = useRouter();
  const ctx = useWorkContextQuery();
  const grants = useGrantsQuery();

  const memberships = Array.isArray(ctx.data?.memberships) ? ctx.data!.memberships : [];
  const grantList = Array.isArray(grants.data) ? grants.data : [];

  const summary = (companyId: string): string => {
    const g = grantList.filter((x) => x.companyId === companyId);
    const parts: string[] = [];
    if (g.some((x) => x.purpose === 'payroll')) parts.push('Payroll');
    const docs = g.filter((x) => x.purpose === 'document').length;
    if (docs) parts.push(`${docs} ${docs === 1 ? 'document' : 'documents'}`);
    return parts.length ? parts.join(' · ') : 'Nothing shared';
  };
  const hasShares = (companyId: string) => grantList.some((x) => x.companyId === companyId);

  const sorted = [...memberships].sort(
    (a, b) => Number(hasShares(b.companyId)) - Number(hasShares(a.companyId)),
  );

  return (
    <ScreenContainer
      refreshing={grants.isRefetching}
      onRefresh={() => {
        grants.refetch();
        ctx.refetch();
      }}>
      <Text variant="muted" className="text-base">
        Choose what each company can see. You can revoke any time.
      </Text>

      {ctx.isPending ? (
        <LoadingState rows={3} />
      ) : ctx.isError ? (
        <ErrorState error={ctx.error} onRetry={() => ctx.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon="business-outline"
          title="No companies yet"
          message="When you join a company, you'll be able to share your details and documents with them here."
        />
      ) : (
        <View className="gap-3">
          {sorted.map((m) => (
            <Pressable
              key={m.companyId}
              onPress={() => router.push({ pathname: '/wallet/sharing/[companyId]', params: { companyId: m.companyId } })}
              className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80">
              <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/10">
                <Ionicons name="business-outline" size={22} color="hsl(var(--brand))" />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-base font-semibold" numberOfLines={1}>
                  {m.companyName}
                </Text>
                <Text variant="muted" className="text-sm">
                  {summary(m.companyId)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
            </Pressable>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}
