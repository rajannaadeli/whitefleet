import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ScreenContainer } from '@/src/components/screen-container';
import { Text } from '@/components/ui/text';
import { useGrantsQuery, useWalletDocumentsQuery } from '@/src/features/wallet/hooks/use-wallet';

function SectionCard({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4 active:opacity-80">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/10">
        <Ionicons name={icon} size={22} color="hsl(var(--brand))" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold">{title}</Text>
        <Text variant="muted" className="text-sm">
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="hsl(var(--text-muted))" />
    </Pressable>
  );
}

/** Wallet home: the worker's owned data, with glanceable status per section. */
export default function WalletHubScreen() {
  const router = useRouter();
  const docs = useWalletDocumentsQuery();
  const grants = useGrantsQuery();

  const docList = Array.isArray(docs.data) ? docs.data : [];
  const verified = docList.filter((d) => d.verificationStatus === 'verified').length;
  const pending = docList.filter((d) => d.verificationStatus === 'pending').length;
  const docsSubtitle = docList.length
    ? `${docList.length} saved · ${verified} verified${pending ? ` · ${pending} pending` : ''}`
    : 'Add your licences and certificates';

  const grantList = Array.isArray(grants.data) ? grants.data : [];
  const sharedCompanies = new Set(grantList.map((g) => g.companyId)).size;
  const sharingSubtitle = sharedCompanies
    ? `Shared with ${sharedCompanies} ${sharedCompanies === 1 ? 'company' : 'companies'}`
    : 'Not shared with anyone yet';

  const go = (href: Href) => () => router.push(href);

  return (
    <ScreenContainer>
      <Text variant="muted" className="text-base">
        Your details and documents — owned by you, shared on your terms.
      </Text>
      <View className="gap-3">
        <SectionCard icon="documents-outline" title="Documents & licences" subtitle={docsSubtitle} onPress={go('/wallet/documents')} />
        <SectionCard icon="person-outline" title="Personal details" subtitle="Name, contact, address" onPress={go('/wallet/personal')} />
        <SectionCard icon="card-outline" title="Bank details" subtitle="For payroll" onPress={go('/wallet/bank')} />
        <SectionCard icon="document-text-outline" title="Tax & Super" subtitle="TFN, super fund" onPress={go('/wallet/tax-super')} />
        <SectionCard icon="share-social-outline" title="Sharing" subtitle={sharingSubtitle} onPress={go('/wallet/sharing')} />
      </View>
    </ScreenContainer>
  );
}
