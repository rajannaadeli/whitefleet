import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { ApiError } from '@/src/api/client';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export interface ErrorStateProps {
  error?: unknown;
  onRetry?: () => void;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

/** Error placeholder with a retry affordance. */
export function ErrorState({ error, onRetry }: ErrorStateProps) {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-8 py-16">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-danger/10">
        <Ionicons name="alert-circle-outline" size={30} color="hsl(var(--danger))" />
      </View>
      <Text variant="h3" className="text-center">
        Couldn’t load this
      </Text>
      <Text variant="muted" className="text-center">
        {messageFor(error)}
      </Text>
      {onRetry ? (
        <Button variant="outline" onPress={onRetry} className="mt-2">
          <Text>Try again</Text>
        </Button>
      ) : null}
    </View>
  );
}
