import { Ionicons } from '@expo/vector-icons';
import { Fragment } from 'react';
import { View } from 'react-native';

import type { AttendanceRoster } from '@/src/api/types/attendance';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useNavColors } from '@/src/lib/theme';

/**
 * The rosters this worker can clock into — one card, hairline-separated rows
 * (no nested cards; craft guide §3.4). Shown before they clock in.
 */
export function RostersSection({ rosters }: { rosters: AttendanceRoster[] }) {
  const c = useNavColors();
  if (!Array.isArray(rosters) || rosters.length === 0) return null;

  return (
    <View className="gap-2">
      <Text variant="small" className="uppercase tracking-wide text-muted-foreground">
        Your rosters
      </Text>
      <Card className="p-0">
        {rosters.map((r, i) => (
          <Fragment key={r.id}>
            {i > 0 ? <View className="ml-4 h-px bg-border" /> : null}
            <View className="min-h-touch flex-row items-center gap-3 px-4 py-3">
              <Ionicons name="briefcase-outline" size={20} color={c.textMuted} />
              <Text className="flex-1 font-medium" numberOfLines={1}>
                {r.name}
              </Text>
              {r.hasGeofence ? (
                <View className="flex-row items-center gap-1">
                  <Ionicons name="location-outline" size={14} color={c.textMuted} />
                  <Text variant="muted" className="text-xs">
                    Geofenced
                  </Text>
                </View>
              ) : null}
            </View>
          </Fragment>
        ))}
      </Card>
    </View>
  );
}
