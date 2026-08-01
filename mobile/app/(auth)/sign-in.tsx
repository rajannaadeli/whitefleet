import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { AuthScaffold } from '@/src/features/auth/components/auth-scaffold';
import { useAuth } from '@/src/providers/auth';

export default function SignIn() {
  const { signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScaffold
      title="Welcome back"
      subtitle="Sign in to your WhiteFleet worker account."
      footer={
        <Link href="/sign-up" asChild>
          <Pressable hitSlop={8}>
            <Text className="text-muted-foreground">
              New here? <Text className="font-semibold text-brand">Create an account</Text>
            </Text>
          </Pressable>
        </Link>
      }>
      <View className="gap-1.5">
        <Label>Email</Label>
        <Input
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
      </View>
      <View className="gap-1.5">
        <Label>Password</Label>
        <Input
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
        />
      </View>
      {error ? <Text className="text-sm text-danger">{error}</Text> : null}
      <Button size="lg" disabled={!email || !password || submitting} onPress={onSubmit} className="mt-2">
        {submitting ? <ActivityIndicator color="white" /> : <Text>Sign in</Text>}
      </Button>
    </AuthScaffold>
  );
}
