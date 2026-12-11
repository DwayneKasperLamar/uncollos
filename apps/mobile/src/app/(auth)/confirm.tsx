import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, RoundButton, Text } from '@/components/ui';
import { checkResetCode, CODE_LENGTH, confirmWithCode, sendNewCode, sendPasswordReset } from '@/lib/session';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

const WAIT = 60; // seconds before another code may be sent

/**
 * Type the code from an email. For a new account (the default) a right code confirms the email and logs the person straight in.
 * With mode=reset it is the code from the forgot-password email, and a right code opens the choose-a-new-password screen.
 */
export default function Confirm() {
  const router = useRouter();
  const { c } = useTheme();
  const { email = '', mode } = useLocalSearchParams<{ email?: string; mode?: string }>();
  const reset = mode === 'reset';
  const { holdSession, signIn, notificationsAsked } = useStore();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(true);
  const [wait, setWait] = useState(WAIT);
  const asking = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // The email was sent a moment ago, so the wait starts now.
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function check(value: string) {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (reset) {
        await checkResetCode(email, value);
        router.replace('/new-password' as Href);
      } else {
        const session = await confirmWithCode(email, value);
        if (notificationsAsked) signIn(session);
        else { holdSession(session); router.push('/notifications'); }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The code did not work. Try again.');
    }
    asking.current = false;
    setBusy(false);
  }

  function change(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    setError(null);
    if (digits.length === CODE_LENGTH) check(digits); // the last digit checks it by itself
  }

  async function again() {
    if (wait > 0 || busy) return;
    setError(null);
    try {
      if (reset) await sendPasswordReset(email);
      else await sendNewCode(email);
      setCode('');
      setNotice('A new code is on its way. The old one no longer works.');
      setWait(WAIT);
      input.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send a new code. Try again.');
    }
  }

  return (
    <Screen>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
          <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
          <View style={{ gap: 4, marginTop: 6 }}>
            <Text weight={900} size={28} accessibilityRole="header">Type your code</Text>
            <Text color="muted" size={12} weight={500}>{`We emailed an ${CODE_LENGTH}-digit code to ${email}. Type it here.`}</Text>
          </View>

          <View>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1, height: 52, borderRadius: radius.field - 6, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
                    borderColor: error ? c.bad : focused && i === code.length ? c.accent : 'transparent',
                  }}
                >
                  <Text weight={900} size={20}>{code[i] ?? ''}</Text>
                </View>
              ))}
            </View>
            {/* One real input lies over the boxes, so typing, pasting and the phone's code suggestion all work. */}
            <TextInput
              ref={input}
              accessibilityLabel={`${CODE_LENGTH}-digit code`}
              value={code}
              onChangeText={change}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              autoFocus
              keyboardType="number-pad"
              maxLength={CODE_LENGTH}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              caretHidden
              editable={!busy}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02 }}
            />
          </View>

          {error && <Text color="bad" size={12} weight={700}>{error}</Text>}
          {notice && <Text color="good" size={12} weight={700}>{notice}</Text>}
          <Button label={busy ? 'Checking…' : reset ? 'Continue' : 'Confirm'} disabled={busy || code.length < CODE_LENGTH} onPress={() => check(code)} />

          <Pressable accessibilityRole="button" accessibilityLabel="Send a new code" disabled={wait > 0 || busy} onPress={again} style={{ paddingVertical: 8, opacity: wait > 0 ? 0.5 : 1 }}>
            <Text color="muted" size={12} weight={800} align="center" style={{ textDecorationLine: 'underline' }}>
              {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="link" accessibilityLabel="Change the email" onPress={() => router.back()} style={{ paddingVertical: 4 }}>
            <Text color="muted" size={12} weight={800} align="center" style={{ textDecorationLine: 'underline' }}>Wrong email? Go back and change it</Text>
          </Pressable>
          <Text color="muted" size={11} weight={500} align="center">{reset ? 'You can also tap the button in the email instead.' : 'You can also tap the button in the email instead, then log in.'}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
