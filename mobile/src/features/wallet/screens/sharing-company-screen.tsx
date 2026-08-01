import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Switch, View } from 'react-native';

import { DOC_SHARE_COPY, PAYROLL_SHARE_COPY, type WalletDocument } from '@/src/api/types/wallet';
import { ScreenContainer } from '@/src/components/screen-container';
import { AppSheet } from '@/src/components/sheet';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { VerificationBadge } from '@/src/features/wallet/components/verification-badge';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import {
  useGrantDocument,
  useGrantPayroll,
  useGrantsQuery,
  useRevokeDocument,
  useRevokePayroll,
  useWalletDocumentsQuery,
} from '@/src/features/wallet/hooks/use-wallet';
import { haptics } from '@/src/lib/haptics';

type Pending = { kind: 'payroll' } | { kind: 'document'; doc: WalletDocument } | null;

function SectionLabel({ children }: { children: string }) {
  return (
    <Text variant="muted" className="px-1 text-xs font-semibold uppercase tracking-wide">
      {children}
    </Text>
  );
}

/** Manage one company's access: payroll + per-document sharing, with consent. */
export default function SharingCompanyScreen() {
  const { companyId } = useLocalSearchParams<{ companyId: string }>();
  const ctx = useWorkContextQuery();
  const grants = useGrantsQuery();
  const docsQ = useWalletDocumentsQuery();
  const grantPayroll = useGrantPayroll();
  const revokePayroll = useRevokePayroll();
  const grantDoc = useGrantDocument();
  const revokeDoc = useRevokeDocument();

  const consentSheet = useRef<BottomSheetModal>(null);
  const pickerSheet = useRef<BottomSheetModal>(null);
  const [pending, setPending] = useState<Pending>(null);

  const companyName = ctx.data?.memberships.find((m) => m.companyId === companyId)?.companyName ?? 'Company';
  const grantList = Array.isArray(grants.data) ? grants.data : [];
  const myGrants = grantList.filter((g) => g.companyId === companyId);
  const payrollGrant = myGrants.find((g) => g.purpose === 'payroll');
  const sharedDocIds = new Set(myGrants.filter((g) => g.purpose === 'document').map((g) => g.refId).filter(Boolean) as string[]);
  const allDocs = Array.isArray(docsQ.data) ? docsQ.data : [];
  const sharedDocs = allDocs.filter((d) => sharedDocIds.has(d.id));
  const shareableDocs = allDocs.filter((d) => !sharedDocIds.has(d.id));
  const busy = grantPayroll.isPending || grantDoc.isPending;

  const togglePayroll = (on: boolean) => {
    if (on) {
      setPending({ kind: 'payroll' });
      consentSheet.current?.present();
    } else {
      Alert.alert('Stop sharing payroll?', `${companyName} will lose access to your bank, tax and super immediately.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop sharing',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokePayroll.mutateAsync(companyId);
              haptics.success();
            } catch {
              haptics.error();
            }
          },
        },
      ]);
    }
  };

  const askShareDoc = (doc: WalletDocument) => {
    pickerSheet.current?.dismiss();
    setPending({ kind: 'document', doc });
    setTimeout(() => consentSheet.current?.present(), 280);
  };

  const stopShareDoc = (doc: WalletDocument) => {
    Alert.alert('Stop sharing?', `${companyName} will lose access to ${doc.name} immediately.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Stop sharing',
        style: 'destructive',
        onPress: async () => {
          try {
            await revokeDoc.mutateAsync({ walletDocumentId: doc.id, companyId });
            haptics.success();
          } catch {
            haptics.error();
          }
        },
      },
    ]);
  };

  const confirmShare = async () => {
    if (!pending) return;
    try {
      if (pending.kind === 'payroll') {
        await grantPayroll.mutateAsync({ companyId, promptCopyVersion: PAYROLL_SHARE_COPY });
      } else {
        await grantDoc.mutateAsync({ walletDocumentId: pending.doc.id, companyId, promptCopyVersion: DOC_SHARE_COPY });
      }
      haptics.success();
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't share", e instanceof Error ? e.message : 'Please try again.');
    } finally {
      consentSheet.current?.dismiss();
      setPending(null);
    }
  };

  const loading = grants.isPending || ctx.isPending;

  return (
    <ScreenContainer>
      <Stack.Screen options={{ title: companyName }} />

      {loading ? (
        <LoadingState rows={3} />
      ) : grants.isError ? (
        <ErrorState error={grants.error} onRetry={() => grants.refetch()} />
      ) : (
        <View className="gap-5">
          {/* Payroll */}
          <View className="gap-2">
            <SectionLabel>Payroll</SectionLabel>
            <View className="rounded-card border border-border bg-card p-4">
              <View className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="text-base font-semibold">Share payroll details</Text>
                  <Text variant="muted" className="text-sm">
                    Bank account · Tax (TFN) · Super
                  </Text>
                </View>
                <Switch
                  value={!!payrollGrant}
                  onValueChange={togglePayroll}
                  disabled={grantPayroll.isPending || revokePayroll.isPending}
                  trackColor={{ true: 'hsl(var(--brand))', false: undefined }}
                />
              </View>
            </View>
          </View>

          {/* Documents */}
          <View className="gap-2">
            <SectionLabel>Documents</SectionLabel>
            {sharedDocs.length > 0 ? (
              <View className="gap-2">
                {sharedDocs.map((doc) => (
                  <View key={doc.id} className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4">
                    <View className="flex-1 gap-1">
                      <Text className="text-base font-semibold" numberOfLines={1}>
                        {doc.name}
                      </Text>
                      <VerificationBadge status={doc.verificationStatus} />
                    </View>
                    <Pressable onPress={() => stopShareDoc(doc)} hitSlop={8} className="px-2 py-1 active:opacity-60">
                      <Text className="text-sm font-medium text-danger">Stop</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <Text variant="muted" className="px-1 text-sm">
                No documents shared with {companyName} yet.
              </Text>
            )}
            <Button variant="outline" onPress={() => pickerSheet.current?.present()} className="mt-1">
              <Ionicons name="add" size={18} color="hsl(var(--brand))" />
              <Text>Share a document</Text>
            </Button>
          </View>

          <Text variant="muted" className="px-1 text-xs">
            {companyName} sees your live details only while shared. Revoke any time and access is removed immediately.
          </Text>
        </View>
      )}

      {/* Consent sheet */}
      <AppSheet ref={consentSheet}>
        <View className="gap-4 px-5 pt-3">
          {pending?.kind === 'payroll' ? (
            <>
              <Text variant="large">Share payroll details with {companyName}?</Text>
              <Text variant="muted">
                They'll be able to see your bank account, tax (TFN) and super so they can pay you. You can stop sharing any time.
              </Text>
            </>
          ) : pending?.kind === 'document' ? (
            <>
              <Text variant="large">Share {pending.doc.name} with {companyName}?</Text>
              <Text variant="muted">They'll see this document while you work with them. You can stop sharing any time.</Text>
            </>
          ) : (
            <View />
          )}
          <Button onPress={confirmShare} disabled={busy}>
            {busy ? <ActivityIndicator color="white" /> : <Ionicons name="share-social-outline" size={18} color="white" />}
            <Text>Share</Text>
          </Button>
          <Pressable onPress={() => consentSheet.current?.dismiss()} className="self-center py-1 active:opacity-60">
            <Text variant="muted">Cancel</Text>
          </Pressable>
        </View>
      </AppSheet>

      {/* Document picker sheet */}
      <AppSheet ref={pickerSheet}>
        <View className="gap-3 px-5 pt-3">
          <Text variant="large">Share a document</Text>
          {shareableDocs.length === 0 ? (
            <Text variant="muted">
              {allDocs.length === 0
                ? 'Add documents to your wallet first, then share them here.'
                : `All your wallet documents are already shared with ${companyName}.`}
            </Text>
          ) : (
            shareableDocs.map((doc) => (
              <Pressable
                key={doc.id}
                onPress={() => askShareDoc(doc)}
                className="flex-row items-center gap-3 rounded-card border border-border bg-card p-3 active:opacity-80">
                <View className="flex-1 gap-1">
                  <Text className="text-base font-semibold" numberOfLines={1}>
                    {doc.name}
                  </Text>
                  <VerificationBadge status={doc.verificationStatus} />
                </View>
                <Ionicons name="share-social-outline" size={18} color="hsl(var(--brand))" />
              </Pressable>
            ))
          )}
        </View>
      </AppSheet>
    </ScreenContainer>
  );
}
