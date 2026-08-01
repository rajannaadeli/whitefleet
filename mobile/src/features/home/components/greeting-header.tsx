import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useAuth } from '@/src/providers/auth';

function greetingFor(date: Date): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Home greeting hero — rendered as the first body element under the shared
 * AppHeader (the menu/bell/avatar controls live in the header now, so this is
 * just the large date + greeting).
 */
export function GreetingHeader() {
  const { user } = useAuth();
  const now = new Date();
  const dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const displayName = (user?.email ?? '').split('@')[0];

  return (
    <View className="gap-1 pb-1">
      <Text variant="muted" className="text-sm">
        {dateLabel}
      </Text>
      <Text className="text-3xl font-extrabold capitalize">
        {greetingFor(now)}
        {displayName ? `, ${displayName}` : ''}
      </Text>
    </View>
  );
}
