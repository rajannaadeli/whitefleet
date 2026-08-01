import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { usePathname, useRouter, type Href } from 'expo-router';
import { createContext, useCallback, useContext, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { UserAvatar } from '@/src/components/user-avatar';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { haptics } from '@/src/lib/haptics';
import { useActiveCompany } from '@/src/providers/active-company';
import { useAuth } from '@/src/providers/auth';

// ─── Context ────────────────────────────────────────────────────────────────────

interface DrawerContextValue {
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: boolean;
}

const DrawerContext = createContext<DrawerContextValue | null>(null);

export function useDrawer(): DrawerContextValue {
  const ctx = useContext(DrawerContext);
  if (!ctx) throw new Error('useDrawer must be used within <DrawerProvider>');
  return ctx;
}

// ─── Nav model ────────────────────────────────────────────────────────────────

interface NavItem {
  href: Href;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  match: string;
  badgeKey?: 'invites';
  /** true → a bottom-tab destination (switch tab); false → pushed (more) section */
  tab?: boolean;
}

interface NavGroup {
  title?: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    items: [
      { href: '/', label: 'Today', icon: 'home-outline', match: '/', tab: true },
      { href: '/schedule', label: 'Schedule', icon: 'calendar-outline', match: '/schedule', tab: true },
      { href: '/tasks', label: 'Tasks', icon: 'checkbox-outline', match: '/tasks', tab: true },
      { href: '/wallet', label: 'Wallet', icon: 'wallet-outline', match: '/wallet', tab: true },
    ],
  },
  {
    title: 'Workspace',
    items: [
      { href: '/compliance', label: 'Compliance', icon: 'shield-checkmark-outline', match: '/compliance' },
      { href: '/documents', label: 'Documents', icon: 'document-text-outline', match: '/documents' },
      { href: '/invitations', label: 'Invitations', icon: 'mail-outline', match: '/invitations', badgeKey: 'invites' },
      { href: '/earnings', label: 'Earnings', icon: 'cash-outline', match: '/earnings' },
      { href: '/training', label: 'Training', icon: 'school-outline', match: '/training' },
      { href: '/chat', label: 'Chat', icon: 'chatbubbles-outline', match: '/chat' },
    ],
  },
];

// ─── Rows ─────────────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="muted" className="px-5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-widest">
      {children}
    </Text>
  );
}

function NavRow({
  item,
  active,
  badge,
  onPress,
}: {
  item: NavItem;
  active: boolean;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      // Gmail-style full-width rounded pill, generous height.
      className={`mx-2 flex-row items-center gap-5 rounded-full py-3 pl-5 pr-4 active:opacity-80 ${
        active ? 'bg-brand/10' : ''
      }`}>
      <Ionicons name={item.icon} size={22} color={active ? 'hsl(var(--brand))' : 'hsl(var(--text-muted))'} />
      <Text className={`flex-1 text-[15px] ${active ? 'font-bold text-brand' : 'font-medium text-foreground'}`}>
        {item.label}
      </Text>
      {badge ? (
        <View className="min-w-[22px] items-center justify-center rounded-full bg-brand px-1.5 py-0.5">
          <Text className="text-[11px] font-bold text-white">{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function FooterRow({
  icon,
  label,
  onPress,
  destructive,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const color = destructive ? 'hsl(var(--destructive))' : 'hsl(var(--text-muted))';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="mx-2 flex-row items-center gap-5 rounded-full py-3 pl-5 pr-4 active:opacity-80">
      <Ionicons name={icon} size={22} color={color} />
      <Text className={`flex-1 text-[15px] font-medium ${destructive ? 'text-destructive' : 'text-foreground'}`}>{label}</Text>
    </Pressable>
  );
}

// ─── Drawer content ───────────────────────────────────────────────────────────

function DrawerContent({ close }: { close: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const { data } = useWorkContextQuery();
  const { activeCompanyId, clear } = useActiveCompany();
  const { open: openCompanySwitcher } = useCompanySwitcher();

  const memberships = Array.isArray(data?.memberships) ? data!.memberships : [];
  const pending = Array.isArray(data?.pendingInvitations) ? data!.pendingInvitations.length : 0;
  const active = memberships.find((m) => m.companyId === activeCompanyId) ?? null;

  const email = user?.email ?? 'Worker';
  const displayName = email.split('@')[0] || 'Worker';
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const isActive = (match: string) =>
    match === '/' ? pathname === '/' || pathname === '/index' : pathname === match || pathname.startsWith(`${match}/`);

  /**
   * Navigate from the drawer and KEEP the back-stack sane:
   * - collapse any pushed detail screens first (so a section never reopens on a
   *   stale detail, and detail screens don't linger across switches);
   * - tab destinations switch tabs; (more) sections open fresh at their root.
   */
  const go = (href: Href) => {
    haptics.selection();
    close();
    if (router.canDismiss()) router.dismissAll();
    router.navigate(href);
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You’ll need to sign in again to access your work.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          close();
          clear();
          await signOut();
        },
      },
    ]);
  };

  return (
    <View className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      {/* Brand wordmark */}
      <View className="px-5 pb-2 pt-3">
        <Text className="text-2xl font-extrabold tracking-tight text-brand">WhiteFleet</Text>
      </View>

      {/* Account: profile (→ Profile) + company switch */}
      <View className="px-3 pb-1">
        <Pressable
          onPress={() => go('/profile')}
          className="flex-row items-center gap-3 rounded-2xl px-2 py-2 active:bg-muted/60">
          <UserAvatar name={displayName} size={44} />
          <View className="flex-1">
            <Text className="text-base font-bold capitalize" numberOfLines={1}>{displayName}</Text>
            <Text variant="muted" className="text-xs" numberOfLines={1}>{email}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
        </Pressable>

        <Pressable
          onPress={() => {
            close();
            openCompanySwitcher();
          }}
          className="mt-1 flex-row items-center gap-2.5 rounded-2xl border border-border bg-card px-3 py-2.5 active:opacity-80">
          <UserAvatar name={active?.companyName ?? 'Company'} uri={active?.logo} size={28} />
          <Text className="flex-1 text-sm font-semibold" numberOfLines={1}>
            {active?.companyName ?? 'No company selected'}
          </Text>
          <Ionicons name="swap-horizontal" size={18} color="hsl(var(--brand))" />
        </Pressable>
      </View>

      {/* Nav list — top-aligned, scrolls only if it overflows */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingVertical: 8 }}
        showsVerticalScrollIndicator={false}>
        {GROUPS.map((group, gi) => (
          <View key={group.title ?? `g-${gi}`}>
            {group.title ? <SectionLabel>{group.title}</SectionLabel> : null}
            {group.items.map((item) => (
              <NavRow
                key={item.label}
                item={item}
                active={isActive(item.match)}
                badge={item.badgeKey === 'invites' ? pending || undefined : undefined}
                onPress={() => go(item.href)}
              />
            ))}
          </View>
        ))}
      </ScrollView>

      {/* Footer */}
      <View className="border-t border-border pt-2" style={{ paddingBottom: insets.bottom + 6 }}>
        <FooterRow icon="settings-outline" label="Settings" onPress={() => go('/settings')} />
        <FooterRow icon="log-out-outline" label="Sign out" destructive onPress={confirmSignOut} />
        {/* <Text variant="muted" className="px-5 pt-1.5 text-[11px]">WhiteFleet · v{version}</Text> */}
      </View>
    </View>
  );
}

// ─── Provider + animated overlay ────────────────────────────────────────────────

export function DrawerProvider({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const panelWidth = Math.min(width * 0.82, 320);

  const [isOpen, setIsOpen] = useState(false);
  const progress = useSharedValue(0);

  const open = useCallback(() => {
    setIsOpen(true);
    progress.value = withTiming(1, { duration: 240 });
  }, [progress]);

  const close = useCallback(() => {
    progress.value = withTiming(0, { duration: 200 }, (finished) => {
      if (finished) runOnJS(setIsOpen)(false);
    });
  }, [progress]);

  const toggle = useCallback(() => {
    if (isOpen) close();
    else open();
  }, [isOpen, open, close]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value * 0.45 }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-panelWidth, 0]) }],
  }));

  return (
    <DrawerContext.Provider value={{ open, close, toggle, isOpen }}>
      {children}

      <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? 'auto' : 'none'} className="z-50">
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]} className="bg-black">
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close menu" />
        </Animated.View>

        <Animated.View
          style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: panelWidth }, panelStyle]}
          className="bg-surface shadow-2xl">
          {isOpen ? <DrawerContent close={close} /> : null}
        </Animated.View>
      </View>
    </DrawerContext.Provider>
  );
}
