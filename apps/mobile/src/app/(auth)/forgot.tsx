import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, RoundButton, Text } from '@/components/ui';
import { sendPasswordReset } from '@/lib/session';

export default function Forgot() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const clean = email.trim();
    if (!clean.includes('@')) return setError('Enter the email you signed up with.');
    setError(null);
    setBusy(true);
    try {
      await sendPasswordReset(clean);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the email. Try again.');
    }
    setBusy(false);
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text weight={900} size={28} accessibilityRole="header">Forgot your password?</Text>
            <Text color="muted" size={12} weight={500}>Type your email. If there is an account for it, we send a link to choose a new password.</Text>
          </View>
          {sent ? (
            <View style={{ gap: 12 }}>
              <Text weight={700} size={13}>If that email has an account, a link is on its way. It can take a minute. Check your spam folder too.</Text>
              <Button label="Back to log in" onPress={() => router.back()} />
            </View>
          ) : (
            <>
              <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" error={!!error} />
              {error && <Text color="bad" size={12} weight={700}>{error}</Text>}
              <Button label={busy ? 'Sending…' : 'Send the link'} disabled={busy} onPress={submit} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
