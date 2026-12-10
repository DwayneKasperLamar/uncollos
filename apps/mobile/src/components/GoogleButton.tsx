// "Continue with Google", the same on the welcome, sign-up and log-in screens. Signs in or, for a new person, makes the account.
import { useState } from 'react';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { Button, Text } from '@/components/ui';
import { logInWithGoogle } from '@/lib/session';
import { useStore } from '@/lib/store';

export function GoogleButton() {
  const router = useRouter();
  const { holdSession, signIn, notificationsAsked } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try {
      const session = await logInWithGoogle(Linking.createURL('signed-in'));
      if (!session) { setBusy(false); return; }
      if (notificationsAsked) signIn(session);
      else { holdSession(session); router.push('/notifications'); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in did not work. Try again.');
    }
    setBusy(false);
  };
  return (
    <View style={{ gap: 6 }}>
      <Button label={busy ? 'Opening Google…' : 'Continue with Google'} variant="line" disabled={busy} onPress={go} />
      {error ? <Text color="bad" size={12} weight={700}>{error}</Text> : null}
    </View>
  );
}
