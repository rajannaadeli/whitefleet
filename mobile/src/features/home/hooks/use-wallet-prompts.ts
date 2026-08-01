/**
 * Today wallet prompts — the home-screen nudge layer (Phase 6).
 *
 * Surfaces the few wallet/compliance things that actually need the worker's
 * attention, each deep-linking to the screen that resolves it:
 *   - a company is waiting on a required document  → the compliance detail
 *   - an owned wallet document expired / expires soon / wasn't verified → wallet
 *
 * Data only — no fetching of its own beyond reusing the existing company-scoped
 * compliance bridge (my-documents) and the global wallet documents query. Both
 * lists are guarded; the section renders nothing when there's nothing to do.
 */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import type { WorkerDocument } from '@/src/api/types/documents';
import type { WalletDocument } from '@/src/api/types/wallet';
import { useMyDocumentsQuery } from '@/src/features/documents/hooks/use-my-documents';
import { useWorkContextQuery } from '@/src/features/home/hooks/use-work-context';
import { useWalletDocumentsQuery } from '@/src/features/wallet/hooks/use-wallet';
import { useActiveCompany } from '@/src/providers/active-company';

export type PromptTone = 'danger' | 'warning' | 'brand';

export interface WalletPrompt {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: PromptTone;
  title: string;
  subtitle: string;
  onPress: () => void;
}

/** How close to expiry (days) before we start nudging. */
const EXPIRY_SOON_DAYS = 30;
/** Keep the section glanceable — never overwhelm Today. */
const MAX_PROMPTS = 4;

const TONE_WEIGHT: Record<PromptTone, number> = { danger: 0, warning: 1, brand: 2 };

function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

/** A required document the company is waiting on → resolve in the compliance flow. */
function compliancePrompt(
  doc: WorkerDocument,
  companyName: string,
  go: (documentLibraryId: string) => void,
): WalletPrompt | null {
  // Already satisfied (shared from wallet) or no worker action pending.
  if (doc.walletMatch?.shared) return null;
  if (doc.displayStatus === 'approved' || doc.displayStatus === 'pending') return null;

  const hasCandidate = !!doc.walletMatch?.candidate;
  const subtitle = doc.walletEligible
    ? hasCandidate
      ? 'Share it from your wallet'
      : 'Add it to your wallet'
    : doc.displayStatus === 'rejected' || doc.displayStatus === 'expired'
      ? 'Upload a new one'
      : 'Upload it';

  const onPress = () => go(doc.documentLibraryId);

  switch (doc.displayStatus) {
    case 'rejected':
      return { id: `req:${doc.documentLibraryId}`, icon: 'alert-circle', tone: 'danger', title: `${doc.name} was rejected`, subtitle, onPress };
    case 'expired':
      return { id: `req:${doc.documentLibraryId}`, icon: 'time', tone: 'danger', title: `${doc.name} has expired`, subtitle, onPress };
    case 'expiring':
      return { id: `req:${doc.documentLibraryId}`, icon: 'time-outline', tone: 'warning', title: `${doc.name} expires soon`, subtitle, onPress };
    case 'missing':
    default:
      return { id: `req:${doc.documentLibraryId}`, icon: 'add-circle-outline', tone: 'brand', title: `${companyName} needs your ${doc.name}`, subtitle, onPress };
  }
}

/** An owned wallet document that's degrading → fix it in the wallet. */
function walletHealthPrompt(doc: WalletDocument, go: () => void): WalletPrompt | null {
  const name = doc.name ?? 'A document';

  if (doc.verificationStatus === 'rejected') {
    return { id: `wal:${doc.id}`, icon: 'alert-circle', tone: 'danger', title: `${name} wasn’t verified`, subtitle: 'Replace it in your wallet', onPress: go };
  }

  const days = daysUntil(doc.values?.expiry);
  if (days === null) return null;
  if (days < 0) {
    return { id: `wal:${doc.id}`, icon: 'time', tone: 'danger', title: `${name} has expired`, subtitle: 'Update it in your wallet', onPress: go };
  }
  if (days <= EXPIRY_SOON_DAYS) {
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
    return { id: `wal:${doc.id}`, icon: 'time-outline', tone: 'warning', title: `${name} expires ${when}`, subtitle: 'Renew it in your wallet', onPress: go };
  }
  return null;
}

export function useWalletPrompts(): { prompts: WalletPrompt[] } {
  const router = useRouter();
  const { activeCompanyId } = useActiveCompany();
  const ctx = useWorkContextQuery();
  const myDocs = useMyDocumentsQuery();
  const walletDocs = useWalletDocumentsQuery();

  const companyName =
    ctx.data?.memberships?.find((m) => m.companyId === activeCompanyId)?.companyName ?? 'A company';

  const prompts = useMemo(() => {
    const out: WalletPrompt[] = [];

    // Company-scoped requirements first (someone is waiting).
    const required = Array.isArray(myDocs.data) ? myDocs.data : [];
    for (const doc of required) {
      const p = compliancePrompt(doc, companyName, (id) =>
        router.push({ pathname: '/compliance-document', params: { documentLibraryId: id } }),
      );
      if (p) out.push(p);
    }

    // Owned wallet documents that are degrading (global, company-agnostic).
    const owned = Array.isArray(walletDocs.data) ? walletDocs.data : [];
    for (const doc of owned) {
      const p = walletHealthPrompt(doc, () => router.push('/wallet/documents'));
      if (p) out.push(p);
    }

    // Most urgent first, stable within a tone (compliance precedes wallet health).
    return out
      .map((p, i) => ({ p, i }))
      .sort((a, b) => TONE_WEIGHT[a.p.tone] - TONE_WEIGHT[b.p.tone] || a.i - b.i)
      .slice(0, MAX_PROMPTS)
      .map(({ p }) => p);
  }, [myDocs.data, walletDocs.data, companyName, router]);

  return { prompts };
}
