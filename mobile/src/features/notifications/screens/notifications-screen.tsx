import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import {
  useNotifications,
  type AppNotification,
  type NotificationSeverity,
} from '@/src/features/notifications/hooks/use-notifications';

// ─── Severity styling ───────────────────────────────────────────────────────────

const SEVERITY: Record<NotificationSeverity, { tint: string; color: string }> = {
  danger:  { tint: 'bg-red-100',     color: '#dc2626' },
  warning: { tint: 'bg-amber-100',   color: '#d97706' },
  success: { tint: 'bg-emerald-100', color: '#059669' },
  info:    { tint: 'bg-brand/15',    color: 'hsl(var(--brand))' },
};

function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const abs = Math.abs(diff);
  const future = diff < 0;
  const min = Math.round(abs / 60_000);
  const hr = Math.round(abs / 3_600_000);
  const day = Math.round(abs / 86_400_000);

  if (min < 1) return 'Just now';
  if (min < 60) return future ? `in ${min}m` : `${min}m ago`;
  if (hr < 24) return future ? `in ${hr}h` : `${hr}h ago`;
  if (day === 1) return future ? 'Tomorrow' : 'Yesterday';
  if (day < 7) return future ? `in ${day}d` : `${day}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

// ─── Notification row ────────────────────────────────────────────────────────────

function NotificationCard({
  item,
  onPress,
}: {
  item: AppNotification & { read: boolean };
  onPress: () => void;
}) {
  const s = SEVERITY[item.severity];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-start gap-3 rounded-card border p-4 active:opacity-80 ${
        item.read ? 'border-border bg-card' : 'border-brand/30 bg-brand/5'
      }`}>
      <View className={`h-10 w-10 items-center justify-center rounded-full ${s.tint}`}>
        <Ionicons name={item.icon} size={20} color={s.color} />
      </View>

      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 text-sm font-semibold" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="muted" className="text-xs">
            {relativeTime(item.timestamp)}
          </Text>
        </View>
        <Text variant="muted" className="text-sm leading-snug" numberOfLines={3}>
          {item.message}
        </Text>
      </View>

      {!item.read ? <View className="mt-1.5 h-2 w-2 rounded-full bg-brand" /> : null}
    </Pressable>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const router = useRouter();
  const { items, isLoading, isError, refetch, markAllRead } = useNotifications();

  // Opening the feed clears the unread badge.
  useEffect(() => {
    if (!isLoading && items.length > 0) markAllRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, items.length]);

  const open = (n: AppNotification) => {
    if (n.route) {
      router.push({ pathname: n.route as never, params: (n.routeParams ?? {}) as never });
    }
  };

  return (
    <ScreenContainer onRefresh={refetch}>
      <Stack.Screen options={{ title: 'Notifications' }} />

      {isLoading ? (
        <LoadingState rows={5} />
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title="You’re all caught up"
          message="New invites, shifts, tasks and document reminders will show up here."
        />
      ) : (
        <View className="gap-2">
          {items.map((n) => (
            <NotificationCard key={n.id} item={n} onPress={() => open(n)} />
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}
