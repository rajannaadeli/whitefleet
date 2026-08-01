import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Default loading skeleton: a few card-shaped placeholders. Screens may pass a
 * custom `rows` count or compose Skeleton directly for a closer content match.
 */
export function LoadingState({ rows = 3 }: { rows?: number }) {
  return (
    <View className="gap-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Card key={i} className="gap-3 p-4">
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-2/5" />
        </Card>
      ))}
    </View>
  );
}
