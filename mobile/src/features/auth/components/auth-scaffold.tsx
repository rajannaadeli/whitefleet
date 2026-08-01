import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';

export interface AuthScaffoldProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/** Shared chrome for sign-in / sign-up: brand mark, heading, keyboard-aware body. */
export function AuthScaffold({ title, subtitle, children, footer }: AuthScaffoldProps) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }}
        contentContainerClassName="px-6 gap-8 flex-grow"
        keyboardShouldPersistTaps="handled">
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-widest text-brand">WhiteFleet</Text>
          <Text variant="h2">{title}</Text>
          <Text variant="muted">{subtitle}</Text>
        </View>

        <View className="gap-4">{children}</View>

        {footer ? <View className="mt-auto items-center pt-6">{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
