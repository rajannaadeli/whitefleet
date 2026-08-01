import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useWalletPrompts, type PromptTone, type WalletPrompt } from '@/src/features/home/hooks/use-wallet-prompts';
import { cn } from '@/src/lib/utils';

/** Tone → token classes + icon colour. Mirrors the InviteBanner accent style. */
const TONE: Record<PromptTone, { wrap: string; iconBg: string; color: string }> = {
  danger: { wrap: 'border-danger/30 bg-danger/10', iconBg: 'bg-danger/15', color: 'hsl(var(--danger))' },
  warning: { wrap: 'border-warning/30 bg-warning/10', iconBg: 'bg-warning/15', color: 'hsl(var(--warning))' },
  brand: { wrap: 'border-brand/30 bg-brand/10', iconBg: 'bg-brand/15', color: 'hsl(var(--brand))' },
};

function PromptCard({ prompt }: { prompt: WalletPrompt }) {
  const tone = TONE[prompt.tone];
  return (
    <Pressable
      onPress={prompt.onPress}
      accessibilityRole="button"
      className={cn('flex-row items-center gap-3 rounded-card border p-4 active:opacity-80', tone.wrap)}>
      <View className={cn('h-10 w-10 items-center justify-center rounded-full', tone.iconBg)}>
        <Ionicons name={prompt.icon} size={20} color={tone.color} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold" numberOfLines={1}>
          {prompt.title}
        </Text>
        <Text variant="muted" className="text-sm" numberOfLines={1}>
          {prompt.subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}

/**
 * Today's "needs your attention" nudges. Renders nothing when the worker is all
 * caught up — an optional accent layer, never a required state on Today.
 */
export function WalletPrompts() {
  const { prompts } = useWalletPrompts();
  if (prompts.length === 0) return null;

  return (
    <View className="gap-2">
      <Text variant="muted" className="text-sm font-semibold uppercase tracking-wide">
        Needs your attention
      </Text>
      {prompts.map((p) => (
        <PromptCard key={p.id} prompt={p} />
      ))}
    </View>
  );
}
