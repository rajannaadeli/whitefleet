import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { WalletDocument } from '@/src/api/types/wallet';
import { VerificationBadge } from './verification-badge';

/** Mask a value for the row preview, showing only the last few characters. */
export function maskValue(value: string | null | undefined): string {
  const t = (value ?? '').trim();
  if (!t) return '';
  if (t.length <= 3) return '•'.repeat(t.length);
  return `${'•'.repeat(Math.max(2, t.length - 3))}${t.slice(-3)}`;
}

export function WalletDocumentCard({ doc, onPress }: { doc: WalletDocument; onPress: () => void }) {
  const expiry = doc.values?.expiry;
  const preview = maskValue(doc.primaryValue);
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/10">
        <Ionicons name={(doc.icon ?? 'document-outline') as keyof typeof Ionicons.glyphMap} size={22} color="hsl(var(--brand))" />
      </View>
      <View className="flex-1 gap-1">
        <Text className="text-base font-semibold" numberOfLines={1}>
          {doc.name ?? 'Document'}
        </Text>
        {(preview || expiry) && (
          <Text variant="muted" className="text-sm" numberOfLines={1}>
            {preview}
            {preview && expiry ? '  ·  ' : ''}
            {expiry ? `Exp ${expiry}` : ''}
          </Text>
        )}
        <VerificationBadge status={doc.verificationStatus} />
      </View>
      <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}
