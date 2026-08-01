import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { AuthScaffold } from '@/src/features/auth/components/auth-scaffold';
import { useAuth } from '@/src/providers/auth';

export default function SignUp() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordTooShort = password.length > 0 && password.length < 6;

  async function onSubmit() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const { needsConfirmation } = await signUp(email, password);
      if (needsConfirmation) {
        setNotice('Check your email to confirm your account, then sign in.');
      } else {
        router.replace('/');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScaffold
      title="Create your account"
      subtitle="Workers own their WhiteFleet account — your profile and documents travel with you across companies."
      footer={
        <Link href="/sign-in" asChild>
          <Pressable hitSlop={8}>
            <Text className="text-muted-foreground">
              Already have an account? <Text className="font-semibold text-brand">Sign in</Text>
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
          placeholder="At least 6 characters"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
        />
        {passwordTooShort ? <Text className="text-sm text-danger">Use at least 6 characters</Text> : null}
      </View>
      {error ? <Text className="text-sm text-danger">{error}</Text> : null}
      {notice ? <Text className="text-sm text-success">{notice}</Text> : null}
      <Button
        size="lg"
        disabled={!email || password.length < 6 || submitting}
        onPress={onSubmit}
        className="mt-2">
        {submitting ? <ActivityIndicator color="white" /> : <Text>Create account</Text>}
      </Button>
    </AuthScaffold>
  );
}
