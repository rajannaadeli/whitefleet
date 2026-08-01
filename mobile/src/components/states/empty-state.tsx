import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Friendly empty placeholder — also used for "coming soon" shell stubs. */
export function EmptyState({ icon = 'sparkles-outline', title, message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-8 py-16">
      <View className="mb-1 h-20 w-20 items-center justify-center rounded-full bg-brand/10">
        <Ionicons name={icon} size={36} color="hsl(var(--brand))" />
      </View>
      <Text variant="h3" className="text-center">
        {title}
      </Text>
      {message ? (
        <Text variant="muted" className="max-w-[300px] text-center leading-6">
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        // Prominent primary action = the "pointer to the next step" (guide §3.8).
        <Button size="lg" onPress={onAction} className="mt-3 px-6">
          <Text>{actionLabel}</Text>
        </Button>
      ) : null}
    </View>
  );
}
