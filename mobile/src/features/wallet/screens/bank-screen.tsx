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

type BankForm = { accountName: string; bsb: string; accountNumber: string; bankName: string };
const EMPTY: BankForm = { accountName: '', bsb: '', accountNumber: '', bankName: '' };

export default function BankScreen() {
  const q = useFinancialDetailsQuery();
  const update = useUpdateFinancialDetails();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<BankForm>(EMPTY);

  const bank = q.data?.bank;
  const hasAny = !!(bank && (bank.accountName || bank.bsb || bank.accountNumber || bank.bankName));

  const startEdit = () => {
    setForm({
      accountName: bank?.accountName ?? '',
      bsb: bank?.bsb ?? '',
      accountNumber: bank?.accountNumber ?? '',
      bankName: bank?.bankName ?? '',
    });
    setEditing(true);
  };

  const save = async () => {
    try {
      await update.mutateAsync({ bank: form });
      haptics.success();
      setEditing(false);
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't save", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const set = (k: keyof BankForm) => (v: string) => setForm((p) => ({ ...p, [k]: v }));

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
          <EditRow label="Account holder name" value={form.accountName} onChange={set('accountName')} placeholder="e.g. Jane Smith" autoCapitalize="words" />
          <EditRow label="BSB" value={form.bsb} onChange={set('bsb')} placeholder="000-000" keyboardType="number-pad" maxLength={7} />
          <EditRow label="Account number" value={form.accountNumber} onChange={set('accountNumber')} placeholder="Account number" keyboardType="number-pad" maxLength={12} />
          <EditRow label="Bank" value={form.bankName} onChange={set('bankName')} placeholder="e.g. Commonwealth Bank" autoCapitalize="words" />
          <Pressable onPress={() => setEditing(false)} className="self-center py-2 active:opacity-60">
            <Text variant="muted">Cancel</Text>
          </Pressable>
        </View>
      ) : !hasAny ? (
        <EmptyState
          icon="card-outline"
          title="No bank details yet"
          message="Add the account companies use to pay you. Only shared with companies you authorise."
          actionLabel="Add bank details"
          onAction={startEdit}
        />
      ) : (
        <View className="gap-3">
          <DetailCard>
            <ReadRow label="Account holder name" value={bank?.accountName} />
            <ReadRow label="BSB" value={bank?.bsb} />
            <ReadRow label="Account number" value={bank?.accountNumber} sensitive />
            <ReadRow label="Bank" value={bank?.bankName} />
          </DetailCard>
          <Text variant="muted" className="px-1 text-xs">
            Only shared with companies you authorise in Sharing.
          </Text>
        </View>
      )}
    </ScreenContainer>
  );
}
