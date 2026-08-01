import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ApiError } from '@/src/api/client';
import { OUTSIDE_GEOFENCE } from '@/src/api/types/attendance';
import { ScreenContainer } from '@/src/components/screen-container';
import { AppSheet } from '@/src/components/sheet';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { useCompanySwitcher } from '@/src/features/company/company-switcher-provider';
import { useClockMutations } from '@/src/features/clock/hooks/use-clock';
import { useAttendanceStatusQuery } from '@/src/features/home/hooks/use-attendance-status';
import { useActiveCompany } from '@/src/providers/active-company';
import { useNavColors } from '@/src/lib/theme';

function timeLabel(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** Live elapsed time since an ISO timestamp, formatted HH:MM:SS. */
function useElapsed(sinceISO: string | null): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!sinceISO) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [sinceISO]);
  if (!sinceISO) return '00:00:00';
  const total = Math.max(0, Math.floor((now - new Date(sinceISO).getTime()) / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(total / 3600))}:${p(Math.floor((total % 3600) / 60))}:${p(total % 60)}`;
}

function ActionError({ error }: { error: unknown }) {
  const geofence = error instanceof ApiError && (error.body as { code?: string } | undefined)?.code === OUTSIDE_GEOFENCE;
  const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  return (
    <View className="flex-row items-start gap-3 rounded-card border border-danger/30 bg-danger/5 p-4">
      <Ionicons
        name={geofence ? 'location-outline' : 'alert-circle-outline'}
        size={20}
        color="hsl(var(--danger))"
      />
      <Text className="flex-1 text-sm text-danger">{message}</Text>
    </View>
  );
}

/**
 * Clock In/Out — the app's core action. One screen, one job (craft guide §3.5):
 * show status, pick a roster if needed, then clock in/out with GPS. Four states
 * on the attendance query; haptic + geofence-aware errors on the action.
 */
export function ClockScreen() {
  const c = useNavColors();
  const { activeCompanyId } = useActiveCompany();
  const { open: openCompanySwitcher } = useCompanySwitcher();
  const attendance = useAttendanceStatusQuery();
  const { clockIn, clockOut } = useClockMutations();
  const rosterSheet = useRef<BottomSheetModal>(null);
  const [selectedRosterId, setSelectedRosterId] = useState<string | null>(null);

  const status = attendance.data;
  const rosters = Array.isArray(status?.rosters) ? status!.rosters : [];

  // Seed roster selection once: the open record's roster, or the only roster.
  useEffect(() => {
    if (!status) return;
    setSelectedRosterId((prev) => prev ?? status.rosterId ?? (rosters.length === 1 ? rosters[0]!.id : null));
  }, [status, rosters]);

  const elapsed = useElapsed(status?.isClockedIn ? status.checkInTime : null);

  // ── States that short-circuit the screen ──
  if (!activeCompanyId) {
    return (
      <ScreenContainer scroll={false}>
        <EmptyState
          icon="business-outline"
          title="No company selected"
          message="Pick a company to clock in."
          actionLabel="Choose company"
          onAction={openCompanySwitcher}
        />
      </ScreenContainer>
    );
  }
  if (attendance.isPending) {
    return (
      <ScreenContainer>
        <Card className="items-center gap-4 p-6">
          <Skeleton className="h-16 w-16 rounded-full" />
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-28" />
        </Card>
      </ScreenContainer>
    );
  }
  if (attendance.isError || !status) {
    return (
      <ScreenContainer scroll={false}>
        <ErrorState error={attendance.error} onRetry={() => attendance.refetch()} />
      </ScreenContainer>
    );
  }

  const clockedIn = status.isClockedIn;
  const selectedRoster = rosters.find((r) => r.id === selectedRosterId) ?? null;
  const busy = clockIn.isPending || clockOut.isPending;
  const actionError = clockIn.error ?? clockOut.error;
  const needsRoster = !clockedIn && rosters.length > 1 && !selectedRoster;
  const noRoster = !clockedIn && rosters.length === 0;

  const onAction = () => {
    if (clockedIn) clockOut.mutate(status.rosterId ?? selectedRosterId);
    else clockIn.mutate(selectedRosterId);
  };

  return (
    <ScreenContainer contentClassName="gap-6 pt-2">
      {/* Status hero */}
      <Card className={`items-center gap-2 p-6 ${clockedIn ? 'border-success/30 bg-success/5' : ''}`}>
        <View
          className={`mb-1 h-16 w-16 items-center justify-center rounded-full ${clockedIn ? 'bg-success/15' : 'bg-brand/10'}`}>
          <Ionicons
            name={clockedIn ? 'radio-button-on' : 'time-outline'}
            size={30}
            color={clockedIn ? 'hsl(var(--success))' : 'hsl(var(--brand))'}
          />
        </View>
        {clockedIn ? (
          <>
            <Text variant="small" className="uppercase tracking-wide text-success">
              On the clock
            </Text>
            <Text className="text-5xl font-extrabold" style={{ fontVariant: ['tabular-nums'] }}>
              {elapsed}
            </Text>
            <Text variant="muted">
              Since {timeLabel(status.checkInTime)}
              {status.rosterName ? ` · ${status.rosterName}` : ''}
            </Text>
          </>
        ) : (
          <>
            <Text variant="small" className="uppercase tracking-wide text-muted-foreground">
              Attendance
            </Text>
            <Text className="text-3xl font-extrabold">
              {status.isClockedOut ? 'Clocked out' : 'Ready to clock in'}
            </Text>
            <Text variant="muted" className="text-center">
              {status.isClockedOut
                ? `Ended at ${timeLabel(status.checkOutTime)}`
                : noRoster
                  ? 'No roster assigned yet'
                  : selectedRoster?.name ?? 'Choose a roster to continue'}
            </Text>
          </>
        )}
      </Card>

      {/* Roster picker — only when choosing among several before clock-in */}
      {!clockedIn && rosters.length > 1 ? (
        <Pressable onPress={() => rosterSheet.current?.present()} accessibilityRole="button">
          <Card className="flex-row items-center justify-between p-4">
            <View className="flex-1">
              <Text variant="small" className="uppercase tracking-wide text-muted-foreground">
                Roster
              </Text>
              <Text className="text-lg font-semibold" numberOfLines={1}>
                {selectedRoster?.name ?? 'Choose a roster'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={c.textMuted} />
          </Card>
        </Pressable>
      ) : null}

      {actionError ? <ActionError error={actionError} /> : null}

      {/* Primary action */}
      {noRoster ? (
        <Text variant="muted" className="text-center">
          You don’t have a roster in this company yet, so there’s nothing to clock into.
        </Text>
      ) : (
        <Button
          size="lg"
          variant={clockedIn ? 'destructive' : 'default'}
          disabled={busy || needsRoster}
          onPress={onAction}>
          {busy ? (
            <ActivityIndicator color="white" />
          ) : (
            <>
              <Ionicons name="location" size={18} color="white" />
              <Text>{clockedIn ? 'Clock out' : needsRoster ? 'Select a roster' : 'Clock in'}</Text>
            </>
          )}
        </Button>
      )}

      {/* Roster selection sheet */}
      <AppSheet ref={rosterSheet}>
        <View className="px-5 pt-3">
          <Text variant="large" className="mb-3">
            Choose a roster
          </Text>
          <View className="gap-1">
            {rosters.map((r) => {
              const active = r.id === selectedRosterId;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    setSelectedRosterId(r.id);
                    rosterSheet.current?.dismiss();
                  }}
                  className="min-h-touch flex-row items-center gap-3 rounded-card px-2 py-2 active:bg-muted">
                  <Ionicons name="briefcase-outline" size={20} color={c.textMuted} />
                  <Text className="flex-1 text-lg font-medium" numberOfLines={1}>
                    {r.name}
                  </Text>
                  {r.hasGeofence ? <Ionicons name="location-outline" size={16} color={c.textMuted} /> : null}
                  {active ? <Ionicons name="checkmark-circle" size={22} color="hsl(var(--brand))" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </AppSheet>
    </ScreenContainer>
  );
}
