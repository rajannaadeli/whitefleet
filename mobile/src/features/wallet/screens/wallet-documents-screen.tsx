import { Ionicons } from '@expo/vector-icons';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { FileViewerModal, OpenFileButton } from '@/src/components/file-viewer-modal';

import type { WalletDocument } from '@/src/api/types/wallet';
import { ScreenContainer } from '@/src/components/screen-container';
import { AppSheet } from '@/src/components/sheet';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { VerificationBadge } from '@/src/features/wallet/components/verification-badge';
import { WalletDocumentCard } from '@/src/features/wallet/components/wallet-document-card';
import { useRemoveWalletDocument, useWalletDocumentsQuery } from '@/src/features/wallet/hooks/use-wallet';
import { haptics } from '@/src/lib/haptics';

const ORDER: Record<WalletDocument['verificationStatus'], number> = { rejected: 0, pending: 1, verified: 2 };

function DetailRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View className="gap-0.5">
      <Text variant="muted" className="text-xs capitalize">
        {label}
      </Text>
      <Text className="text-base">{value}</Text>
    </View>
  );
}

function DocumentDetail({ doc, onRemove, removing }: { doc: WalletDocument; onRemove: () => void; removing: boolean }) {
  const entries = Object.entries(doc.values ?? {});
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  return (
    <View className="gap-4 px-5 pt-3">
      <View className="gap-2">
        <Text variant="large" numberOfLines={3}>
          {doc.name ?? 'Document'}
        </Text>
        <VerificationBadge status={doc.verificationStatus} />
      </View>

      {entries.length > 0 && (
        <View className="gap-3 rounded-card border border-border bg-card p-4">
          {entries.map(([k, v]) => (
            <DetailRow key={k} label={k} value={String(v)} />
          ))}
        </View>
      )}

      {doc.uploadUrl ? (
        <OpenFileButton
          url={doc.uploadUrl}
          label={doc.uploadName ? `View · ${doc.uploadName}` : undefined}
          onImageOpen={setViewerUrl}
        />
      ) : null}

      <Button variant="destructive" disabled={removing} onPress={onRemove}>
        <Ionicons name="trash-outline" size={18} color="white" />
        <Text>Remove from wallet</Text>
      </Button>

      <FileViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />
    </View>
  );
}

/** The worker's owned documents & licences. Four states; tap for detail. */
export default function WalletDocumentsScreen() {
  const router = useRouter();
  const docs = useWalletDocumentsQuery();
  const remove = useRemoveWalletDocument();
  const sheet = useRef<BottomSheetModal>(null);
  const [selected, setSelected] = useState<WalletDocument | null>(null);

  const list = Array.isArray(docs.data) ? docs.data : [];
  const sorted = [...list].sort((a, b) => ORDER[a.verificationStatus] - ORDER[b.verificationStatus]);

  const open = (doc: WalletDocument) => {
    setSelected(doc);
    sheet.current?.present();
  };

  const confirmRemove = (doc: WalletDocument) => {
    Alert.alert('Remove document?', 'Companies you shared this with will lose access immediately.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await remove.mutateAsync(doc.id);
            haptics.success();
            sheet.current?.dismiss();
          } catch {
            haptics.error();
          }
        },
      },
    ]);
  };

  return (
    <ScreenContainer refreshing={docs.isRefetching} onRefresh={() => docs.refetch()}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/wallet/add-document')} hitSlop={10} accessibilityLabel="Add document">
              <Ionicons name="add" size={26} color="hsl(var(--brand))" />
            </Pressable>
          ),
        }}
      />
      {docs.isPending ? (
        <LoadingState rows={3} />
      ) : docs.isError ? (
        <ErrorState error={docs.error} onRetry={() => docs.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon="documents-outline"
          title="No documents yet"
          message="Add your licences and certificates once — then share them with any company that needs them."
        />
      ) : (
        sorted.map((doc) => <WalletDocumentCard key={doc.id} doc={doc} onPress={() => open(doc)} />)
      )}

      <AppSheet ref={sheet}>
        {selected ? (
          <DocumentDetail doc={selected} removing={remove.isPending} onRemove={() => confirmRemove(selected)} />
        ) : (
          <View />
        )}
      </AppSheet>
    </ScreenContainer>
  );
}
