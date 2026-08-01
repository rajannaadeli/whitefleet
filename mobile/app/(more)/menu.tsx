import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { Text } from '@/components/ui/text';
import { CompanyChip } from '@/src/features/company/components/company-switcher';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';

interface Item {
  href: Href;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  badge?: number;
}

function GridItem({ item, onPress }: { item: Item; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="w-[48%] gap-2 rounded-card border border-border bg-card p-4 active:opacity-80">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/10">
        <Ionicons name={item.icon} size={22} color="hsl(var(--brand))" />
        {item.badge ? (
          <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1">
            <Text className="text-[10px] font-bold text-primary-foreground">{item.badge}</Text>
          </View>
        ) : null}
      </View>
      <Text className="text-lg font-semibold">{item.label}</Text>
    </Pressable>
  );
}

export default function MoreMenuScreen() {
  const router = useRouter();
  const { data } = useWorkContextQuery();
  const pendingCount = Array.isArray(data?.pendingInvitations) ? data!.pendingInvitations.length : 0;

  const items: Item[] = [
    { href: '/compliance', label: 'Compliance', icon: 'shield-checkmark-outline' },
    { href: '/training', label: 'Training', icon: 'school-outline' },
    { href: '/earnings', label: 'Earnings', icon: 'cash-outline' },
    { href: '/invitations', label: 'Invitations', icon: 'mail-outline', badge: pendingCount || undefined },
    { href: '/notifications', label: 'Notifications', icon: 'notifications-outline' },
    { href: '/chat', label: 'Chat', icon: 'chatbubbles-outline' },
    { href: '/profile', label: 'Profile', icon: 'person-outline' },
    { href: '/rnr-demo', label: 'RNR demo', icon: 'color-palette-outline' },
  ];

  return (
    <ScreenContainer>
      <CompanyChip />
      <View className="flex-row flex-wrap justify-between gap-y-3">
        {items.map((item) => (
          <GridItem key={item.label} item={item} onPress={() => router.push(item.href)} />
        ))}
      </View>
    </ScreenContainer>
  );
}
