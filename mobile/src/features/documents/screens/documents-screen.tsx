import { useRouter } from 'expo-router';

import type { WorkerDocument } from '@/src/api/types/documents';
import { ScreenContainer } from '@/src/components/screen-container';
import { EmptyState } from '@/src/components/states/empty-state';
import { ErrorState } from '@/src/components/states/error-state';
import { LoadingState } from '@/src/components/states/loading-state';
import { DocumentCard, STATUS } from '@/src/features/documents/components/document-card';
import { useMyDocumentsQuery } from '@/src/features/documents/hooks/use-my-documents';
import { useActiveCompany } from '@/src/providers/active-company';

/**
 * Compliance — the worker's required documents per company. Tapping a card opens
 * the full detail screen (wallet path for canonical docs, upload for custom).
 */
export default function DocumentsScreen() {
  const router = useRouter();
  const { activeCompanyId } = useActiveCompany();
  const docs = useMyDocumentsQuery();

  const list = Array.isArray(docs.data) ? docs.data : [];
  // A requirement met from the wallet is satisfied → sort like "approved".
  const priority = (d: WorkerDocument) => (d.walletMatch?.shared ? 4 : STATUS[d.displayStatus].priority);
  const sorted = [...list].sort((a, b) => priority(a) - priority(b));

  if (!activeCompanyId) {
    return (
      <ScreenContainer scroll={false}>
        <EmptyState icon="business-outline" title="No company selected" message="Pick a company to see your document requirements." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer refreshing={docs.isRefetching} onRefresh={() => docs.refetch()}>
      {docs.isPending ? (
        <LoadingState rows={3} />
      ) : docs.isError ? (
        <ErrorState error={docs.error} onRetry={() => docs.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon="shield-checkmark-outline"
          title="No documents needed yet"
          message="When this company assigns you a role, the licences and certificates you need will appear here."
        />
      ) : (
        sorted.map((doc) => (
          <DocumentCard
            key={doc.documentLibraryId}
            doc={doc}
            onPress={() =>
              router.push({ pathname: '/compliance-document', params: { documentLibraryId: doc.documentLibraryId } })
            }
          />
        ))
      )}
    </ScreenContainer>
  );
}
