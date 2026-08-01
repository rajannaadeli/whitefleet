import { Stack } from 'expo-router';

import { AppHeader } from '@/src/components/navigation/app-header';
import { useNavColors } from '@/src/lib/theme';

export default function WalletStackLayout() {
  const c = useNavColors();
  return (
    <Stack
      screenOptions={{
        animation: 'none',
        header: ({ options, navigation, back }) => (
          <AppHeader
            title={options.title}
            leading={back ? 'back' : 'menu'}
            onBack={() => navigation.goBack()}
          />
        ),
        contentStyle: { backgroundColor: c.background },
      }}>
      <Stack.Screen name="index" options={{ title: 'Wallet' }} />
      <Stack.Screen name="documents" options={{ title: 'Documents & licences' }} />
      <Stack.Screen name="add-document" options={{ title: 'Add document' }} />
      <Stack.Screen name="personal" options={{ title: 'Personal details' }} />
      <Stack.Screen name="bank" options={{ title: 'Bank details' }} />
      <Stack.Screen name="tax-super" options={{ title: 'Tax & Super' }} />
      <Stack.Screen name="sharing/index" options={{ title: 'Sharing' }} />
      <Stack.Screen name="sharing/[companyId]" options={{ title: 'Company' }} />
    </Stack>
  );
}
