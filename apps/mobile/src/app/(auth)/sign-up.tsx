import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { GoogleButton } from '@/components/GoogleButton';
import { Button, Field, RoundButton, Text } from '@/components/ui';
import { signUp } from '@/lib/session';
import { useStore } from '@/lib/store';

export default function SignUp() {
  const router = useRouter();
  const { holdSession, signIn, notificationsAsked } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(false);

  async function submit() {
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email)) return setError('Enter your name and a valid email.');
    if (password.length < 8) return setError('Your password needs at least 8 characters.');
    setError(null);
    setBusy(true);
    try {
      const made = await signUp(name.trim(), email.trim(), password);
      if ('confirmEmail' in made) setCheck(true);
      else if (notificationsAsked) signIn(made.session);
      else { holdSession(made.session); router.push('/notifications'); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-up did not work. Try again.');
    }
    setBusy(false);
  }

  if (check) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
          <Text weight={900} size={26} accessibilityRole="header">Check your email</Text>
          <Text color="muted" size={13} weight={500}>{`We sent a link to ${email.trim()}. Tap it, then come back and log in.`}</Text>
          <Button label="Log in" onPress={() => router.replace('/log-in')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text weight={900} size={28} accessibilityRole="header">Create your account</Text>
            <Text color="muted" size={12} weight={500}>It takes a minute. Then you can save art and buy it.</Text>
          </View>
          <Field placeholder="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={!!error && !name.trim()} />
          <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
          <View>
            <Field placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" textContentType="newPassword" error={!!error && password.length < 8} />
            <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow((s) => !s)} style={{ position: 'absolute', right: 14, top: 14 }}>
              <Icon name={show ? 'eyeOff' : 'eye'} size={20} color="muted" />
            </Pressable>
          </View>
          <Text color="muted" size={11} weight={500}>At least 8 characters.</Text>
          {error && <Text color="bad" size={12} weight={700}>{error}</Text>}
          <Button label={busy ? 'Creating…' : 'Create account'} disabled={busy} onPress={submit} />
          <Text color="muted" size={11} weight={700} align="center">or</Text>
          <GoogleButton />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
