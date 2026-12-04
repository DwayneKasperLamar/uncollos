import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, RoundButton, Text } from '@/components/ui';
import { useStore } from '@/lib/store';

export default function LogIn() {
  const router = useRouter();
  const { signIn } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setError(null);
    // MOCK: the server checks the password here. A wrong one will answer "That email and password do not match."
    signIn();
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text weight={900} size={28} accessibilityRole="header">Welcome back</Text>
            <Text color="muted" size={12} weight={500}>Log in to see what you saved and where your order is.</Text>
          </View>
          <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" error={!!error} />
          <View>
            <Field placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" textContentType="password" error={!!error} />
            <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow((s) => !s)} style={{ position: 'absolute', right: 14, top: 14 }}>
              <Icon name={show ? 'eyeOff' : 'eye'} size={20} color="muted" />
            </Pressable>
          </View>
          {error && <Text color="bad" size={12} weight={700}>{error}</Text>}
          <Text size={12} weight={700} align="right" style={{ textDecorationLine: 'underline' }}>Forgot password?</Text>
          <Button label="Log in" onPress={submit} />
          <Text color="muted" size={11} weight={700} align="center">or</Text>
          <Button label="Continue with Google" variant="line" onPress={signIn} />
          <Pressable accessibilityRole="link" accessibilityLabel="Create an account" onPress={() => router.replace('/sign-up')} style={{ paddingVertical: 8 }}>
            <Text color="muted" size={12} weight={500} align="center">
              New here? <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Create an account</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
