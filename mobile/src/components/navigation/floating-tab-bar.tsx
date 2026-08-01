import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { useColorScheme } from 'nativewind';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { cn } from '@/src/lib/utils';
import { haptics } from '@/src/lib/haptics';
import { useNavColors } from '@/src/lib/theme';

/** Height the floating bar occupies; screens pad their scroll content by this. */
export const FLOATING_TAB_BAR_SPACE = 110;

type TabDef = {
  name: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
};

const TABS: TabDef[] = [
  { name: 'index', label: 'Today', icon: 'today-outline', activeIcon: 'today' },
  { name: 'schedule', label: 'Schedule', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'tasks', label: 'Tasks', icon: 'checkbox-outline', activeIcon: 'checkbox' },
  { name: 'wallet', label: 'Wallet', icon: 'wallet-outline', activeIcon: 'wallet' },
];

/**
 * iOS-clean floating navigation with a frosted "liquid glass" pill (expo-blur)
 * and a separate circular primary action — Clock In/Out (craft guide §3.1).
 * Each item is icon-over-label; the active one sits in a raised chip.
 */
export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const c = useNavColors();
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const activeRouteName = state.routes[state.index]?.name;

  const go = (name: string) => {
    if (name !== activeRouteName) haptics.selection();
    navigation.navigate(name);
  };

  const onClock = () => {
    haptics.light();
    navigation.navigate('clock');
  };

  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 10 }}
      className="flex-row items-center justify-between px-5 ">
      {/* Frosted glass pill (outer wrapper carries the soft shadow) */}
      <View className="rounded-full">
        <BlurView
          intensity={isDark ? 40 : 60}
          tint={isDark ? 'dark' : 'light'}
          experimentalBlurMethod="dimezisBlurView"
          className={cn(
            'flex-row items-center gap-1 overflow-hidden rounded-full px-2 py-2',
            // subtle rim highlight = the "glass" edge
            isDark ? 'border border-white/15' : 'border border-black/5',
          )}>
          {TABS.map((t, i) => {
            const active = t.name === activeRouteName;
            return (
              <Pressable
                key={i}
                onPress={() => go(t.name)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t.label}
                className={cn(
                  'min-w-[63px] items-center justify-center rounded-full p-2',
                  active && (isDark ? 'bg-white/5' : 'bg-black/[0.03]'),
                )}>
                <Ionicons name={active ? t.activeIcon : t.icon} size={20} color={active ? c.brand : c.textMuted} />
                <Text
                  className="text-[8.5px] font-semibold"
                  style={{ color: active ? c.brand : c.textMuted }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </BlurView>
      </View>

      {/* Primary action: Clock In/Out — solid brand so it stays unmissable */}
      <Pressable
        onPress={onClock}
        accessibilityRole="button"
        accessibilityLabel="Clock in or out"
        accessibilityState={{ selected: activeRouteName === 'clock' }}
        className="h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-brand shadow-floating active:opacity-90">
        <Ionicons name="time-outline" size={28} color="white" />
      </Pressable>
    </View>
  );
}
