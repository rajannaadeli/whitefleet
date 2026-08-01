import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { AttendanceStatus } from '@/src/api/types/attendance';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { cn } from '@/src/lib/utils';
import { useNavColors } from '@/src/lib/theme';

function timeLabel(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * The Today hero: the worker's clock status as the loudest element on the
 * screen. Tapping opens the Clock screen (the floating action does the same).
 */
export function HomeHero({ status }: { status: AttendanceStatus }) {
  const router = useRouter();
  const c = useNavColors();

  const state = status.isClockedIn ? 'in' : status.isClockedOut ? 'out' : 'idle';
  const dotClass = state === 'in' ? 'bg-success' : state === 'out' ? 'bg-muted-foreground' : 'bg-brand';
  const statusLabel = state === 'in' ? 'On the clock' : state === 'out' ? 'Clocked out' : 'Not clocked in';
  const statusColor = state === 'in' ? 'text-success' : 'text-foreground';

  const subline =
    state === 'in'
      ? `Since ${timeLabel(status.checkInTime)}${status.rosterName ? ` · ${status.rosterName}` : ''}`
      : state === 'out'
        ? `Clocked out at ${timeLabel(status.checkOutTime)}`
        : status.hasRosterAssignment
          ? 'Tap to start your shift'
          : 'No roster assigned yet';

  return (
    <Pressable
      onPress={() => router.push('/clock')}
      accessibilityRole="button"
      accessibilityLabel={`${statusLabel}. Open clock.`}>
      <Card className={cn('gap-4 p-5', state === 'in' && 'border-success/30 bg-success/5')}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className={cn('h-2.5 w-2.5 rounded-full', dotClass)} />
            <Text variant="small" className="uppercase tracking-wide text-muted-foreground">
              Attendance
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
        </View>
        <View className="gap-1">
          <Text className={cn('text-3xl font-extrabold', statusColor)}>{statusLabel}</Text>
          <Text variant="muted">{subline}</Text>
        </View>
      </Card>
    </Pressable>
  );
}

/** Loading placeholder that mirrors the hero layout. */
export function HomeHeroSkeleton() {
  return (
    <Card className="gap-4 p-5">
      <View className="flex-row items-center gap-2">
        <Skeleton className="h-2.5 w-2.5 rounded-full" />
        <Skeleton className="h-3 w-24" />
      </View>
      <View className="gap-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </View>
    </Card>
  );
}
