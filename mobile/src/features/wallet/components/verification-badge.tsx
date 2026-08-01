import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { VerificationStatus } from '@/src/api/types/wallet';

const MAP: Record<
  VerificationStatus,
  { label: string; icon: keyof typeof Ionicons.glyphMap; bg: string; text: string; color: string }
> = {
  pending: { label: 'Pending review', icon: 'time-outline', bg: 'bg-brand/10', text: 'text-brand', color: 'hsl(var(--brand))' },
  verified: { label: 'Verified', icon: 'checkmark-circle', bg: 'bg-success/10', text: 'text-success', color: 'hsl(var(--success))' },
  rejected: { label: 'Rejected', icon: 'close-circle', bg: 'bg-danger/10', text: 'text-danger', color: 'hsl(var(--danger))' },
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const s = MAP[status] ?? MAP.pending;
  return (
    <View className={`flex-row items-center gap-1 self-start rounded-full px-2 py-1 ${s.bg}`}>
      <Ionicons name={s.icon} size={12} color={s.color} />
      <Text className={`text-xs font-medium ${s.text}`}>{s.label}</Text>
    </View>
  );
}
