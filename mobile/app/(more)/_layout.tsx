import { Stack } from 'expo-router';

import { AppHeader } from '@/src/components/navigation/app-header';
import { useNavColors } from '@/src/lib/theme';

export default function MoreStackLayout() {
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
      <Stack.Screen name="menu" options={{ title: 'More' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="documents" options={{ title: 'Documents' }} />
      <Stack.Screen name="compliance" options={{ title: 'Compliance' }} />
      <Stack.Screen name="compliance-document" options={{ title: 'Document' }} />
      <Stack.Screen name="training" options={{ title: 'Training' }} />
      <Stack.Screen name="earnings" options={{ title: 'Earnings' }} />
      <Stack.Screen name="invitations" options={{ title: 'Invitations' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="chat" options={{ title: 'Chat' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile' }} />
      <Stack.Screen name="rnr-demo" options={{ title: 'RNR components' }} />
    </Stack>
  );
}
