import '../global.css';

import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { ThemeProvider } from '@react-navigation/native';
import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { NAV_THEME } from '@/lib/theme';
import { DrawerProvider } from '@/src/components/navigation/app-drawer';
import { CompanySwitcherProvider } from '@/src/features/company/company-switcher-provider';
import { ActiveCompanyProvider } from '@/src/providers/active-company';
import { AuthProvider, useAuth } from '@/src/providers/auth';
import { QueryProvider } from '@/src/providers/query-client';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};




/** Branded boot screen shown while the persisted session is restored. */
function BootScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-background">
      <Text variant="h1" className="text-brand">
        WhiteFleet
      </Text>
      <ActivityIndicator color="hsl(var(--brand))" />
    </View>
  );
}

/** Auth gate: restores session (no flash), then routes auth vs. app shell. */
function RootNavigator() {
  const { session, loading } = useAuth();
  const { colorScheme } = useColorScheme();

  if (loading) return <BootScreen />;

  const theme = colorScheme === 'dark' ? NAV_THEME.dark : NAV_THEME.light;

  // ThemeProvider gives every navigator the themed background — without it
  // expo-router defaults to the light theme, so dark mode flashed white between
  // screens and scene backgrounds didn't match.
  return (
    <ThemeProvider value={theme}>
      <Stack
        screenOptions={{
          headerShown: false,
          // Instant navigation (no transition) — avoids the flash and keeps it
          // snappy; we can revisit motion polish later.
          animation: 'none',
          contentStyle: { backgroundColor: theme.colors.background },
        }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(more)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  if (!fontsLoaded) return <BootScreen />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryProvider>
          <AuthProvider>
            <ActiveCompanyProvider>
              <BottomSheetModalProvider>
                <CompanySwitcherProvider>
                  <DrawerProvider>
                    <StatusBar style="auto" />
                    <RootNavigator />
                    {/* RNR overlays (dialog, dropdown, tooltip) portal into here */}
                    <PortalHost />
                  </DrawerProvider>
                </CompanySwitcherProvider>
              </BottomSheetModalProvider>
            </ActiveCompanyProvider>
          </AuthProvider>
        </QueryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
