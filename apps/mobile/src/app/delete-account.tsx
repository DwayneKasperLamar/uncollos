import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Field, Text } from '@/components/ui';
import { deleteAccount } from '@/lib/me';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

/** Removes the account for good. Typing DELETE is the guard; the server does the removing. */
export default function DeleteAccount() {
  const { c } = useTheme();
  const { signOut } = useStore();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [says, setSays] = useState('');
  const go = async () => {
    setBusy(true);
    setSays('');
    try { await deleteAccount(); setDone(true); } catch (e) { setSays(e instanceof Error ? e.message : 'Could not delete. Try again.'); }
    setBusy(false);
  };

  if (done) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 30 }}>
          <Text weight={900} size={20} align="center">Your account is deleted</Text>
          <Text color="muted" size={13} weight={500} align="center">Thank you for having been here.</Text>
          <Button label="Close" onPress={signOut} style={{ paddingHorizontal: 40 }} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen>
      <SubHeader title="Delete account" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 8 }}>
            <Text weight={800} size={15}>This cannot be undone</Text>
            <Text color="muted" size={13} weight={500}>Your sign-in, saved art, addresses and notifications are removed. Your certificates say Private collector. Records of orders and tickets you paid for are kept, because a business must keep them.</Text>
          </View>
          <Field placeholder="Type DELETE to go on" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} maxLength={10} />
          {says ? <Text color="bad" size={12} weight={700}>{says}</Text> : null}
          <Button label={busy ? 'Deleting…' : 'Delete my account'} variant="line" disabled={busy || typed.trim() !== 'DELETE'} onPress={() => { void go(); }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
