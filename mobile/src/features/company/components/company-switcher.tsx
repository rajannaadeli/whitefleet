import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { UserAvatar } from '@/src/components/user-avatar';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useActiveCompany } from '@/src/providers/active-company';

/** Tappable chip showing the active company; opens the switcher sheet. */
export function CompanyChip({ onPress }: { onPress?: () => void }) {
  const { data } = useWorkContextQuery();
  const { activeCompanyId } = useActiveCompany();
  const { open } = useCompanySwitcher();
  const memberships = Array.isArray(data?.memberships) ? data!.memberships : [];
  const active = memberships.find((m) => m.companyId === activeCompanyId);

  return (
    <Pressable
      onPress={onPress ?? open}
      className="min-h-touch flex-row items-center gap-3 self-start rounded-card border border-border bg-card px-3 py-2 active:opacity-80">
      <UserAvatar name={active?.companyName ?? '—'} uri={active?.logo} size={28} />
      <View>
        <Text variant="small" className="uppercase tracking-wide text-muted-foreground">
          Company
        </Text>
        <Text className="font-semibold" numberOfLines={1}>
          {active?.companyName ?? 'Select a company'}
        </Text>
      </View>
      <Ionicons name="chevron-down" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}
