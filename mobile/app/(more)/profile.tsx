import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { UserAvatar } from '@/src/components/user-avatar';
import { Text } from '@/components/ui/text';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useActiveCompany } from '@/src/providers/active-company';
import { useAuth } from '@/src/providers/auth';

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
  onPress,
  destructive,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  last?: boolean;
}) {
  const tint = destructive ? 'hsl(var(--destructive))' : 'hsl(var(--text-muted))';
  return (
    <Pressable onPress={onPress} className="active:bg-muted/50">
      <View className={`min-h-touch flex-row items-center gap-3 px-4 py-3.5 ${last ? '' : 'border-b border-border'}`}>
        <Ionicons name={icon} size={20} color={tint} />
        <Text className={`flex-1 text-base ${destructive ? 'text-destructive font-medium' : ''}`}>{label}</Text>
        {!destructive ? <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" /> : null}
      </View>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { data } = useWorkContextQuery();
  const { activeCompanyId, clear } = useActiveCompany();
  const { open: openCompanySwitcher } = useCompanySwitcher();
  const router = useRouter();

  const memberships = Array.isArray(data?.memberships) ? data!.memberships : [];
  const active = memberships.find((m) => m.companyId === activeCompanyId);
  const email = user?.email ?? 'Worker';
  const displayName = email.split('@')[0] || 'Worker';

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
        {/* Identity header */}
        <View className="items-center gap-3 py-4">
          <UserAvatar name={displayName} size={84} />
          <View className="items-center gap-0.5">
            <Text variant="h3" className="capitalize">{displayName}</Text>
            <Text variant="muted" className="text-sm">{email}</Text>
          </View>
          {active ? (
            <View className="mt-1 flex-row items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1">
              <Ionicons name="business" size={12} color="hsl(var(--brand))" />
              <Text className="text-xs font-semibold text-brand">{active.companyName}</Text>
            </View>
          ) : null}
        </View>

        <View className="gap-2">
          <SectionLabel>Your details</SectionLabel>
          <Group>
            <Row icon="person-circle-outline" label="Personal details" onPress={() => router.push('/wallet/personal')} />
            <Row icon="wallet-outline" label="My documents" onPress={() => router.navigate('/documents')} />
            <Row icon="shield-checkmark-outline" label="Compliance" onPress={() => router.navigate('/compliance')} last />
          </Group>
        </View>

        <View className="gap-2">
          <SectionLabel>Account</SectionLabel>
          <Group>
            <Row icon="business-outline" label="Switch company" onPress={openCompanySwitcher} />
            <Row icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} last />
          </Group>
        </View>

        <View className="gap-2">
          <SectionLabel>Session</SectionLabel>
          <Group>
            <Row icon="log-out-outline" label="Sign out" destructive onPress={confirmSignOut} last />
          </Group>
        </View>
      </View>
    </ScreenContainer>
  );
}
