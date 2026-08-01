import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import type { DocumentStatus, WorkerDocument } from '@/src/api/types/documents';
import { Text } from '@/components/ui/text';
import { cn } from '@/src/lib/utils';

/** Status presentation + sort priority (action-needed first). */
export const STATUS: Record<
  DocumentStatus,
  { label: string; bg: string; text: string; priority: number }
> = {
  missing: { label: 'Not submitted', bg: 'bg-muted', text: 'text-muted-foreground', priority: 0 },
  rejected: { label: 'Rejected', bg: 'bg-danger/10', text: 'text-danger', priority: 1 },
  expired: { label: 'Expired', bg: 'bg-danger/10', text: 'text-danger', priority: 1 },
  expiring: { label: 'Expiring soon', bg: 'bg-warning/10', text: 'text-warning', priority: 2 },
  pending: { label: 'In review', bg: 'bg-brand/10', text: 'text-brand', priority: 3 },
  approved: { label: 'Approved', bg: 'bg-success/10', text: 'text-success', priority: 4 },
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const s = STATUS[status];
  return (
    <View className={cn('self-start rounded-full px-2.5 py-1', s.bg)}>
      <Text className={cn('text-xs font-semibold', s.text)}>{s.label}</Text>
    </View>
  );
}

/** Shown when a requirement is satisfied by a shared wallet document. */
export function MetFromWalletBadge({ verificationStatus }: { verificationStatus: string }) {
  const verified = verificationStatus === 'verified';
  return (
    <View className="flex-row items-center gap-1 self-start rounded-full bg-brand/10 px-2.5 py-1">
      <Ionicons name="wallet" size={11} color="hsl(var(--brand))" />
      <Text className="text-xs font-semibold text-brand">{verified ? 'From wallet · Verified' : 'From wallet'}</Text>
    </View>
  );
}

function expiryLabel(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const STATUS_ICON: Record<DocumentStatus, keyof typeof Ionicons.glyphMap> = {
  missing: 'alert-circle-outline',
  rejected: 'close-circle-outline',
  expired: 'time-outline',
  expiring: 'time-outline',
  pending: 'hourglass-outline',
  approved: 'checkmark-circle-outline',
};

/** One document card — Pressable is the root so the entire surface is tappable on Android. */
export function DocumentCard({ doc, onPress }: { doc: WorkerDocument; onPress: () => void }) {
  const expiry = expiryLabel(doc.submission?.expiryDate ?? null);
  const isShared = !!doc.walletMatch?.shared;
  const status = doc.displayStatus;
  const s = STATUS[status];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80">
      {/* Icon circle — colour reflects status */}
      <View className={cn('h-11 w-11 items-center justify-center rounded-full', isShared ? 'bg-brand/10' : `${s.bg}`)}>
        <Ionicons
          name={isShared ? 'wallet' : STATUS_ICON[status]}
          size={22}
          color={isShared ? 'hsl(var(--brand))' : `hsl(var(--${status === 'approved' ? 'success' : status === 'missing' ? 'text-muted' : status === 'pending' ? 'brand' : 'danger'}))`}
        />
      </View>

      {/* Text */}
      <View className="flex-1 gap-1">
        <Text className="text-base font-semibold" numberOfLines={1}>
          {doc.name}
        </Text>
        <View className="flex-row flex-wrap items-center gap-1.5">
          {isShared ? (
            <MetFromWalletBadge verificationStatus={doc.walletMatch!.shared!.verificationStatus} />
          ) : (
            <StatusBadge status={status} />
          )}
          {expiry ? (
            <View className="flex-row items-center gap-1">
              <Ionicons name="calendar-outline" size={11} color="hsl(var(--text-muted))" />
              <Text variant="muted" className="text-xs">Exp {expiry}</Text>
            </View>
          ) : null}
        </View>
        {doc.requiredByRole ? (
          <Text variant="muted" className="text-xs">
            {doc.requiredByRole}
          </Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}
