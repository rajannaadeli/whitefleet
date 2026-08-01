import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { useDrawer } from '@/src/components/navigation/app-drawer';
import { UserAvatar } from '@/src/components/user-avatar';
import { useNotifications } from '@/src/features/notifications/hooks/use-notifications';
import { useNavColors } from '@/src/lib/theme';
import { useAuth } from '@/src/providers/auth';

export interface AppHeaderProps {
  title?: string;
  /** 'menu' shows the hamburger (top-level), 'back' shows a back arrow (pushed). */
  leading?: 'menu' | 'back';
  onBack?: () => void;
  /** hide the right-side bell + avatar cluster (rarely needed) */
  hideActions?: boolean;
}

function IconButton({
  name,
  onPress,
  label,
  children,
}: {
  name?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  children?: React.ReactNode;
}) {
  const c = useNavColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      className="h-10 w-10 items-center justify-center rounded-full active:bg-muted">
      {name ? <Ionicons name={name} size={24} color={c.textPrimary} /> : children}
    </Pressable>
  );
}

/**
 * The app-wide top bar: a leading control (hamburger or back), the screen title,
 * and a right cluster with the notification bell (badge) + profile avatar.
 * Wired into every navigator's `header` option for one consistent surface.
 */
export function AppHeader({ title, leading = 'menu', onBack, hideActions }: AppHeaderProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useNavColors();
  const { open: openDrawer } = useDrawer();
  const { unreadCount } = useNotifications();
  const { user } = useAuth();

  const displayName = (user?.email ?? 'Worker').split('@')[0] || 'Worker';

  return (
    <View
      style={{ paddingTop: insets.top }}
      className="border-b border-border bg-surface">
      <View className="h-14 flex-row items-center gap-1 px-2">
        {leading === 'back' ? (
          <IconButton name="chevron-back" label="Go back" onPress={() => (onBack ? onBack() : router.back())} />
        ) : (
          <IconButton name="menu" label="Open menu" onPress={openDrawer} />
        )}

        <Text className="flex-1 px-1 text-xl font-extrabold" numberOfLines={1} style={{ color: c.textPrimary }}>
          {title ?? ''}
        </Text>

        {!hideActions ? (
          <View className="flex-row items-center">
            <IconButton label="Notifications" onPress={() => router.navigate('/notifications')}>
              <View>
                <Ionicons name="notifications-outline" size={24} color={c.textPrimary} />
                {unreadCount > 0 ? (
                  <View
                    className="absolute -right-1.5 -top-1.5 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1"
                    style={{ height: 16 }}>
                    <Text className="text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</Text>
                  </View>
                ) : null}
              </View>
            </IconButton>

            <Pressable
              onPress={() => router.navigate('/profile')}
              accessibilityRole="button"
              accessibilityLabel="Profile"
              hitSlop={8}
              className="ml-1 h-10 w-10 items-center justify-center active:opacity-80">
              <UserAvatar name={displayName} size={32} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
