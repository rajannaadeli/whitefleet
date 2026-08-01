import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useColorScheme } from 'nativewind';
import { Alert, Linking, Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { Text } from '@/components/ui/text';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { haptics } from '@/src/lib/haptics';
import { useActiveCompany } from '@/src/providers/active-company';
import { useAuth } from '@/src/providers/auth';

// ─── Building blocks ──────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="muted" className="px-1 pb-1 pt-2 text-xs font-bold uppercase tracking-widest">
      {children}
    </Text>
  );
}

function Group({ children }: { children: React.ReactNode }) {
  return <View className="overflow-hidden rounded-card border border-border bg-card">{children}</View>;
}

function Row({
  icon,
  label,
  value,
  onPress,
  destructive,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  last?: boolean;
}) {
  const tint = destructive ? 'hsl(var(--destructive))' : 'hsl(var(--text-muted))';
  const body = (
    <View className={`min-h-touch flex-row items-center gap-3 px-4 py-3.5 ${last ? '' : 'border-b border-border'}`}>
      <Ionicons name={icon} size={20} color={tint} />
      <Text className={`flex-1 text-base ${destructive ? 'text-destructive font-medium' : ''}`}>{label}</Text>
      {value ? <Text variant="muted" className="text-sm">{value}</Text> : null}
      {onPress && !value ? <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} className="active:bg-muted/50">
      {body}
    </Pressable>
  );
}

// ─── Appearance picker ──────────────────────────────────────────────────────────

type Scheme = 'system' | 'light' | 'dark';
const SCHEME_OPTS: { key: Scheme; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { key: 'light', label: 'Light', icon: 'sunny-outline' },
  { key: 'dark', label: 'Dark', icon: 'moon-outline' },
];

function AppearancePicker() {
  const { colorScheme, setColorScheme } = useColorScheme();
  // nativewind reports the resolved scheme; we treat the stored preference loosely.
  const current = colorScheme ?? 'light';

  return (
    <View className="flex-row gap-2">
      {SCHEME_OPTS.map((opt) => {
        const active = opt.key === current || (opt.key === 'system' && false);
        return (
          <Pressable
            key={opt.key}
            onPress={() => {
              haptics.selection();
              setColorScheme(opt.key);
            }}
            className={`flex-1 items-center gap-1.5 rounded-card border py-3 active:opacity-80 ${
              active ? 'border-brand bg-brand/10' : 'border-border bg-card'
            }`}>
            <Ionicons name={opt.icon} size={20} color={active ? 'hsl(var(--brand))' : 'hsl(var(--text-muted))'} />
            <Text className={`text-xs font-medium ${active ? 'text-brand' : ''}`}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { clear } = useActiveCompany();
  const { open: openCompanySwitcher } = useCompanySwitcher();

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const email = user?.email ?? '—';

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You’ll need to sign in again to access your work.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          clear();
          await signOut();
        },
      },
    ]);
  };

  return (
    <ScreenContainer>
      <View className="gap-5">
        <View className="gap-2">
          <SectionLabel>Account</SectionLabel>
          <Group>
            <Row icon="mail-outline" label="Email" value={email} />
            <Row icon="person-circle-outline" label="Profile" onPress={() => router.push('/profile')} />
            <Row icon="business-outline" label="Switch company" onPress={openCompanySwitcher} last />
          </Group>
        </View>

        <View className="gap-2">
          <SectionLabel>Appearance</SectionLabel>
          <AppearancePicker />
        </View>

        <View className="gap-2">
          <SectionLabel>Notifications</SectionLabel>
          <Group>
            <Row icon="notifications-outline" label="View notifications" onPress={() => router.navigate('/notifications')} />
            <Row
              icon="settings-outline"
              label="System notification settings"
              onPress={() => Linking.openSettings()}
              last
            />
          </Group>
        </View>

        <View className="gap-2">
          <SectionLabel>About</SectionLabel>
          <Group>
            <Row icon="information-circle-outline" label="App version" value={`v${version}`} />
            <Row icon="shield-checkmark-outline" label="Privacy policy" onPress={() => Linking.openURL('https://whitefleet.com.au/privacy').catch(() => {})} />
            <Row icon="document-text-outline" label="Terms of service" onPress={() => Linking.openURL('https://whitefleet.com.au/terms').catch(() => {})} last />
          </Group>
        </View>

        <View className="gap-2">
          <SectionLabel>Session</SectionLabel>
          <Group>
            <Row icon="log-out-outline" label="Sign out" destructive onPress={confirmSignOut} last />
          </Group>
        </View>

        <Text variant="muted" className="px-1 pt-1 text-center text-xs">
          WhiteFleet Mobile · v{version}
        </Text>
      </View>
    </ScreenContainer>
  );
}
