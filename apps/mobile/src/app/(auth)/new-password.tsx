import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, RoundButton, Text } from '@/components/ui';
import { chooseNewPassword } from '@/lib/session';
import { useStore } from '@/lib/store';

/** The last step of "forgot password": the code was right, so choose a new password and go straight in. */
export default function NewPassword() {
  const router = useRouter();
  const { holdSession, signIn, notificationsAsked } = useStore();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (password.length < 8) return setError('Your password needs at least 8 characters.');
    if (password !== again) return setError('The two passwords are not the same.');
    setError(null);
    setBusy(true);
    try {
      const session = await chooseNewPassword(password);
      if (notificationsAsked) signIn(session);
      else { holdSession(session); router.push('/notifications'); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The password was not saved. Try again.');
    }
    setBusy(false);
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text weight={900} size={28} accessibilityRole="header">Choose a new password</Text>
            <Text color="muted" size={12} weight={500}>At least 8 characters. Then you are logged in.</Text>
          </View>
          <View>
            <Field placeholder="New password" value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" textContentType="newPassword" error={!!error && password.length < 8} />
            <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow((v) => !v)} style={{ position: 'absolute', right: 14, top: 14 }}>
              <Icon name={show ? 'eyeOff' : 'eye'} size={20} color="muted" />
            </Pressable>
          </View>
          <Field placeholder="Type it again" value={again} onChangeText={setAgain} secureTextEntry={!show} autoCapitalize="none" textContentType="newPassword" error={!!error && password !== again} />
          {error && <Text color="bad" size={12} weight={700}>{error}</Text>}
          <Button label={busy ? 'Saving…' : 'Save and log in'} disabled={busy} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
