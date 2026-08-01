import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { FileViewerModal, OpenFileButton } from '@/src/components/file-viewer-modal';

import type { WorkerDocument } from '@/src/api/types/documents';
import { DOC_SHARE_COPY } from '@/src/api/types/wallet';
import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { StatusBadge } from '@/src/features/documents/components/document-card';
import { useMyDocumentsQuery, useUploadMyDocument } from '@/src/features/documents/hooks/use-my-documents';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { DateField } from '@/src/features/wallet/components/date-field';
import { FileAttach } from '@/src/features/wallet/components/file-attach';
import { VerificationBadge } from '@/src/features/wallet/components/verification-badge';
import { useGrantDocument } from '@/src/features/wallet/hooks/use-wallet';
import type { PickedFile } from '@/src/lib/file-picker';
import { haptics } from '@/src/lib/haptics';
import { useActiveCompany } from '@/src/providers/active-company';

function DetailRow({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <Ionicons name={icon} size={16} color="hsl(var(--text-muted))" />
      <Text variant="muted" className="text-sm">
        {label}
      </Text>
    </View>
  );
}

/** Full-screen detail of one compliance requirement — wallet path or upload. */
export default function ComplianceDocumentScreen() {
  const { documentLibraryId } = useLocalSearchParams<{ documentLibraryId: string }>();
  const router = useRouter();
  const { activeCompanyId } = useActiveCompany();
  const docs = useMyDocumentsQuery();
  const ctx = useWorkContextQuery();
  const grantDoc = useGrantDocument();
  const upload = useUploadMyDocument();

  const [file, setFile] = useState<PickedFile | null>(null);
  const [expiry, setExpiry] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);

  const companyName = ctx.data?.memberships.find((m) => m.companyId === activeCompanyId)?.companyName ?? 'this company';
  const list = Array.isArray(docs.data) ? docs.data : [];
  const doc: WorkerDocument | null = list.find((d) => d.documentLibraryId === documentLibraryId) ?? null;

  if (docs.isPending) {
    return (
      <ScreenContainer>
        <Stack.Screen options={{ title: 'Document' }} />
        <LoadingState rows={3} />
      </ScreenContainer>
    );
  }
  if (!doc) {
    return (
      <ScreenContainer scroll={false}>
        <Stack.Screen options={{ title: 'Document' }} />
        <EmptyState icon="document-outline" title="Document not found" message="This requirement is no longer available." />
      </ScreenContainer>
    );
  }

  const shared = doc.walletMatch?.shared;
  const candidate = doc.walletMatch?.candidate;

  const confirmShare = () => {
    if (!candidate || !activeCompanyId) return;
    Alert.alert(
      `Share with ${companyName}?`,
      `${candidate.name ?? doc.name} will be shared with ${companyName} to meet this requirement. You can revoke any time in Sharing.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Share',
          onPress: async () => {
            try {
              await grantDoc.mutateAsync({ walletDocumentId: candidate.walletDocumentId, companyId: activeCompanyId, promptCopyVersion: DOC_SHARE_COPY });
              haptics.success();
              router.back();
            } catch (e) {
              haptics.error();
              Alert.alert("Couldn't share", e instanceof Error ? e.message : 'Please try again.');
            }
          },
        },
      ],
    );
  };

  const sub = doc.submission;
  const fileUrl = sub?.filePath ?? sub?.frontImage ?? sub?.images?.[0] ?? null;
  const hasSubmission = !!(sub?.filePath || sub?.frontImage || sub?.backImage);

  const submitUpload = async () => {
    if (!file) return;
    if (doc.expiryRequired && !expiry) {
      Alert.alert('Expiry required', 'Please set the expiry date for this document.');
      return;
    }
    try {
      await upload.mutateAsync({
        documentLibraryId: doc.documentLibraryId,
        base64Data: file.base64Data,
        mimeType: file.mimeType,
        fileName: file.fileName,
        side: 'file',
        expiryDate: expiry || undefined,
      });
      haptics.success();
      router.back();
    } catch (e) {
      haptics.error();
      Alert.alert("Couldn't upload", e instanceof Error ? e.message : 'Please try again.');
    }
  };

  return (
    <>
    <ScreenContainer>
      <Stack.Screen options={{ title: doc.name }} />

      <View className="gap-2">
        {shared ? (
          <View className="flex-row items-center gap-2">
            <View className="flex-row items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1">
              <Ionicons name="wallet" size={12} color="hsl(var(--brand))" />
              <Text className="text-xs font-semibold text-brand">Met from wallet</Text>
            </View>
            <VerificationBadge status={shared.verificationStatus} />
          </View>
        ) : (
          <StatusBadge status={doc.displayStatus} />
        )}
      </View>

      {doc.details ? <Text variant="muted">{doc.details}</Text> : null}
      <View className="gap-2">
        {doc.requiredByRole ? <DetailRow icon="briefcase-outline" label={`Required for ${doc.requiredByRole}`} /> : null}
        {doc.expiryRequired ? <DetailRow icon="time-outline" label="Has an expiry date" /> : null}
        <DetailRow
          icon={doc.walletEligible ? 'wallet-outline' : 'business-outline'}
          label={doc.walletEligible ? 'Common document — share from your wallet' : 'Company-specific — upload directly'}
        />
      </View>

      {/* Canonical / common → wallet path */}
      {doc.walletEligible ? (
        shared ? (
          <View className="flex-row gap-2 rounded-card border border-border bg-card p-3">
            <Ionicons name="checkmark-circle" size={18} color="hsl(var(--success))" style={{ marginTop: 1 }} />
            <Text variant="muted" className="flex-1 text-xs">
              Shared with {companyName} from your wallet. Manage this in Wallet → Sharing.
            </Text>
          </View>
        ) : candidate ? (
          <Button onPress={confirmShare} disabled={grantDoc.isPending}>
            {grantDoc.isPending ? <ActivityIndicator color="white" /> : <Ionicons name="share-social-outline" size={18} color="white" />}
            <Text>Share with {companyName}</Text>
          </Button>
        ) : (
          <View className="gap-2">
            <Button variant="outline" onPress={() => router.push('/wallet/add-document')}>
              <Ionicons name="add" size={18} color="hsl(var(--brand))" />
              <Text>Add to wallet</Text>
            </Button>
            <Text variant="muted" className="text-center text-xs">
              Add this document to your wallet, then come back to share it.
            </Text>
          </View>
        )
      ) : /* Custom → upload path */ hasSubmission && !replacing ? (
        <View className="gap-2">
          {fileUrl ? (
            <OpenFileButton url={fileUrl} onImageOpen={setViewerUrl} />
          ) : null}
          <Button variant="outline" onPress={() => { setFile(null); setReplacing(true); }}>
            <Ionicons name="refresh-outline" size={18} color="hsl(var(--brand))" />
            <Text>Replace</Text>
          </Button>
        </View>
      ) : (
        <View className="gap-3">
          <Text className="text-sm font-semibold">Upload your document</Text>
          <FileAttach file={file} onChange={setFile} />
          {doc.expiryRequired ? <DateField label="Expiry date" value={expiry} onChange={setExpiry} required /> : null}
          <Button onPress={submitUpload} disabled={!file || upload.isPending}>
            {upload.isPending ? <ActivityIndicator color="white" /> : <Ionicons name="cloud-upload-outline" size={18} color="white" />}
            <Text>{hasSubmission ? 'Replace document' : 'Upload document'}</Text>
          </Button>
          {hasSubmission ? (
            <Text className="text-center text-xs text-muted-foreground" onPress={() => setReplacing(false)}>
              Cancel
            </Text>
          ) : null}
        </View>
      )}
    </ScreenContainer>

    <FileViewerModal url={viewerUrl} onClose={() => setViewerUrl(null)} />
    </>
  );
}
