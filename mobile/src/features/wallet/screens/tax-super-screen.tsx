import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Text } from '@/components/ui/text';
import { DetailCard, EditRow, ReadRow } from '@/src/features/wallet/components/detail-fields';
import { useFinancialDetailsQuery, useUpdateFinancialDetails } from '@/src/features/wallet/hooks/use-wallet';
import { haptics } from '@/src/lib/haptics';

type TaxForm = { tfn: string; fundName: string; memberNumber: string; usi: string };
const EMPTY: TaxForm = { tfn: '', fundName: '', memberNumber: '', usi: '' };

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="muted" className="px-1 text-xs font-semibold uppercase tracking-wide">
      {children}
    </Text>
  );
}

export default function TaxSuperScreen() {
  const q = useFinancialDetailsQuery();
  const update = useUpdateFinancialDetails();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<TaxForm>(EMPTY);

  const tax = q.data?.tax;
  const sup = q.data?.superDetails;
  const hasAny = !!(tax?.tfn || sup?.fundName || sup?.memberNumber || sup?.usi);

  const startEdit = () => {
    setForm({
      tfn: tax?.tfn ?? '',
      fundName: sup?.fundName ?? '',
      memberNumber: sup?.memberNumber ?? '',
      usi: sup?.usi ?? '',
    });
    setEditing(true);
  };

  const save = async () => {
    try {
      await update.mutateAsync({
        tax: { tfn: form.tfn },
        superDetails: { fundName: form.fundName, memberNumber: form.memberNumber, usi: form.usi },
      });
      haptics.success();
      setEditing(false);
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't save", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const set = (k: keyof TaxForm) => (v: string) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <ScreenContainer>
      <Stack.Screen
        options={{
          headerRight: () =>
            q.isPending ? null : editing ? (
              <Pressable onPress={save} disabled={update.isPending} hitSlop={10}>
                <Text className="font-semibold text-brand">{update.isPending ? 'Saving…' : 'Save'}</Text>
              </Pressable>
            ) : (
              <Pressable onPress={startEdit} hitSlop={10}>
                <Text className="font-semibold text-brand">Edit</Text>
              </Pressable>
            ),
        }}
      />

      {q.isPending ? (
        <LoadingState rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : editing ? (
        <View className="gap-4">
          <EditRow label="Tax File Number (TFN)" value={form.tfn} onChange={set('tfn')} placeholder="000 000 000" keyboardType="number-pad" maxLength={11} />
          <EditRow label="Super fund name" value={form.fundName} onChange={set('fundName')} placeholder="e.g. AustralianSuper" autoCapitalize="words" />
          <EditRow label="Member number" value={form.memberNumber} onChange={set('memberNumber')} placeholder="Member number" />
          <EditRow label="USI (Unique Superannuation Identifier)" value={form.usi} onChange={set('usi')} placeholder="USI" autoCapitalize="characters" />
          <Pressable onPress={() => setEditing(false)} className="self-center py-2 active:opacity-60">
            <Text variant="muted">Cancel</Text>
          </Pressable>
        </View>
      ) : !hasAny ? (
        <EmptyState
          icon="document-text-outline"
          title="No tax or super details yet"
          message="Add your TFN and super fund. Only shared with companies you authorise."
          actionLabel="Add details"
          onAction={startEdit}
        />
      ) : (
        <View className="gap-4">
          <View className="gap-2">
            <SectionLabel>Tax</SectionLabel>
            <DetailCard>
              <ReadRow label="Tax File Number (TFN)" value={tax?.tfn} sensitive />
            </DetailCard>
          </View>
          <View className="gap-2">
            <SectionLabel>Super</SectionLabel>
            <DetailCard>
              <ReadRow label="Fund name" value={sup?.fundName} />
              <ReadRow label="Member number" value={sup?.memberNumber} />
              <ReadRow label="USI" value={sup?.usi} sensitive />
            </DetailCard>
          </View>
          <Text variant="muted" className="px-1 text-xs">
            Your TFN is sensitive — only shared with companies you authorise in Sharing.
          </Text>
        </View>
      )}
    </ScreenContainer>
  );
}
