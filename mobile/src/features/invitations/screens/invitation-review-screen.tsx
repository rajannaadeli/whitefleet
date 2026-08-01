import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { UserAvatar } from '@/src/components/user-avatar';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import {
  useAcceptInvitationMutation,
  useDeclineInvitationMutation,
  useInvitationReviewQuery,
} from '@/src/features/invitations/hooks/use-invitations';

function SectionRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View className="flex-row items-center gap-3 py-2">
      <View className="h-8 w-8 items-center justify-center rounded-full bg-muted">
        <Ionicons name={icon} size={16} color="hsl(var(--text-muted))" />
      </View>
      <View className="flex-1">
        <Text variant="muted" className="text-xs">{label}</Text>
        <Text className="text-sm font-medium">{value}</Text>
      </View>
    </View>
  );
}

function RequirementBadge({ label }: { label: string }) {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full border border-border bg-muted/50 px-3 py-1.5">
      <Ionicons name="document-text-outline" size={13} color="hsl(var(--text-muted))" />
      <Text className="text-xs text-muted-foreground">{label}</Text>
    </View>
  );
}

export default function InvitationReviewScreen() {
  const router = useRouter();
  const { invitationId } = useLocalSearchParams<{ invitationId: string }>();
  const id = invitationId ? Number(invitationId) : null;

  const review = useInvitationReviewQuery(id);
  const accept = useAcceptInvitationMutation();
  const decline = useDeclineInvitationMutation();

  const [showDeclineInput, setShowDeclineInput] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  const inv = review.data;
  const busy = accept.isPending || decline.isPending;

  function handleAccept() {
    if (!id) return;
    Alert.alert(
      'Accept invitation',
      `Join ${inv?.company?.name ?? 'this company'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          style: 'default',
          onPress: async () => {
            try {
              await accept.mutateAsync(id);
              router.back();
            } catch {
              Alert.alert('Error', 'Failed to accept invitation. Please try again.');
            }
          },
        },
      ],
    );
  }

  function handleDeclineSubmit() {
    if (!id) return;
    decline.mutate(
      { invitationId: id, reason: declineReason.trim() || undefined },
      {
        onSuccess: () => router.back(),
        onError: () => Alert.alert('Error', 'Failed to decline invitation. Please try again.'),
      },
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Review Invitation', headerBackTitle: 'Invitations' }} />
      <ScreenContainer>
        {review.isPending ? (
          <LoadingState rows={4} />
        ) : review.isError ? (
          <ErrorState error={review.error} onRetry={() => review.refetch()} />
        ) : !inv ? null : (
          <View className="gap-4">
            {/* Company header */}
            <View className="items-center gap-3 py-2">
              <UserAvatar name={inv.company?.name ?? ''} uri={inv.company?.logo ?? null} size={72} />
              <View className="items-center gap-1">
                <Text className="text-2xl font-bold">{inv.company?.name ?? 'Unknown company'}</Text>
                {inv.company?.suburb ? (
                  <Text variant="muted" className="text-sm">{inv.company.suburb}</Text>
                ) : null}
              </View>
            </View>

            {/* Company details */}
            <View className="rounded-card border border-border bg-card px-4">
              {inv.company?.abn ? (
                <SectionRow icon="business-outline" label="ABN" value={inv.company.abn} />
              ) : null}
              {inv.designation ? (
                <SectionRow icon="briefcase-outline" label="Your Role" value={inv.designation.name} />
              ) : null}
              {inv.expiresAt ? (
                <SectionRow
                  icon="time-outline"
                  label="Invitation expires"
                  value={new Date(inv.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
                />
              ) : null}
            </View>

            {/* Pre-onboarding description */}
            {inv.company?.preOnboardingDescription ? (
              <View className="rounded-card border border-border bg-card p-4 gap-2">
                <Text className="text-sm font-semibold">About this company</Text>
                <Text variant="muted" className="text-sm leading-relaxed">
                  {inv.company.preOnboardingDescription}
                </Text>
              </View>
            ) : null}

            {/* Compliance requirements */}
            {inv.designation && (inv.designation.documentRequirements.length > 0 || inv.designation.trainingRequirements.length > 0) ? (
              <View className="rounded-card border border-border bg-card p-4 gap-3">
                <View className="gap-0.5">
                  <Text className="text-sm font-semibold">What you'll need to provide</Text>
                  <Text variant="muted" className="text-xs">
                    These requirements come with the {inv.designation.name} role.
                  </Text>
                </View>
                {inv.designation.documentRequirements.length > 0 ? (
                  <View className="gap-2">
                    <Text className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Documents</Text>
                    <View className="flex-row flex-wrap gap-2">
                      {inv.designation.documentRequirements.map((d) => (
                        <RequirementBadge key={d} label={d} />
                      ))}
                    </View>
                  </View>
                ) : null}
                {inv.designation.trainingRequirements.length > 0 ? (
                  <View className="gap-2">
                    <Text className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Training</Text>
                    <View className="flex-row flex-wrap gap-2">
                      {inv.designation.trainingRequirements.map((t) => (
                        <RequirementBadge key={t} label={t} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Decline reason input */}
            {showDeclineInput ? (
              <View className="rounded-card border border-border bg-card p-4 gap-3">
                <Text className="text-sm font-semibold">Reason for declining</Text>
                <TextInput
                  value={declineReason}
                  onChangeText={setDeclineReason}
                  placeholder="Optional — why are you declining?"
                  multiline
                  numberOfLines={3}
                  className="text-sm text-foreground min-h-[72px] rounded-lg border border-border bg-background px-3 py-2"
                  placeholderTextColor="hsl(var(--text-muted))"
                />
                <View className="flex-row gap-3">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onPress={() => setShowDeclineInput(false)}
                    disabled={busy}
                  >
                    <Text>Cancel</Text>
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onPress={handleDeclineSubmit}
                    disabled={busy}
                  >
                    <Text>Confirm Decline</Text>
                  </Button>
                </View>
              </View>
            ) : (
              /* Primary actions */
              <View className="gap-3 pt-2">
                <Button className="w-full" onPress={handleAccept} disabled={busy}>
                  <Text className="font-semibold">Accept Invitation</Text>
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onPress={() => setShowDeclineInput(true)}
                  disabled={busy}
                >
                  <Text>Decline</Text>
                </Button>
              </View>
            )}
          </View>
        )}
      </ScreenContainer>
    </>
  );
}
