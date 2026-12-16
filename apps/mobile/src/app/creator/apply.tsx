import { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Page, Says, problemOf } from '@/components/StaffUI';
import { Button, Field, Note, Text, tap } from '@/components/ui';
import { applyAsCreator } from '@/lib/creators';
import { TERMS_URL } from '@/lib/terms';
import { useTheme } from '@/lib/theme';

/** An artist asks to become a creator. Nothing is promised: a person at Uncollos decides. */
export default function Apply() {
  const router = useRouter();
  const { c } = useTheme();
  const [f, setF] = useState({ artistName: '', bio: '', link: '', legalName: '' });
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const ready = f.artistName.trim().length >= 2 && f.legalName.trim().length >= 3 && ok;
  const send = async () => {
    setBusy(true); setSays('');
    try { await applyAsCreator({ ...f, acceptTerms: true }); router.replace('/creator' as Href); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Become a creator">
      <Note>Your artist name, your few words and your pieces are public. Your legal name and your documents are not: only our staff see them.</Note>
      <Field placeholder="Name shown on your pieces" value={f.artistName} onChangeText={(artistName) => set({ artistName })} maxLength={60} />
      <Field placeholder="About you (a few lines)" value={f.bio} onChangeText={(bio) => set({ bio })} maxLength={500} multiline style={{ height: 100, paddingTop: 14, textAlignVertical: 'top' }} />
      <Field placeholder="A link to your work (optional)" value={f.link} onChangeText={(link) => set({ link })} maxLength={200} autoCapitalize="none" keyboardType="url" />
      <Field placeholder="Your full legal name (staff only)" value={f.legalName} onChangeText={(legalName) => set({ legalName })} maxLength={120} />
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} accessibilityLabel="I accept the Terms of Use and Sale, including how claims and royalties work" onPress={() => { tap(); setOk((v) => !v); }}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: ok ? c.accent : c.muted, backgroundColor: ok ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
          {ok ? <Icon name="check" size={14} color="artInk" /> : null}
        </View>
        <Text size={13} weight={600} style={{ flex: 1 }}>I accept the Terms of Use and Sale, including how claims and royalties work (clause 5).</Text>
      </Pressable>
      <Button label="Read the Terms" variant="line" height={42} onPress={() => { WebBrowser.openBrowserAsync(TERMS_URL).catch(() => {}); }} />
      <Says text={says} />
      <Button label={busy ? 'Sending…' : 'Send application'} disabled={!ready || busy} onPress={send} />
    </Page>
  );
}
