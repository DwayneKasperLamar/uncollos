import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Card, Loaded, Page, Says, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text, tap } from '@/components/ui';
import { getClaimable, sendClaim } from '@/lib/claims';
import { pickFiles } from '@/lib/creators';
import { useTheme } from '@/lib/theme';
import type { Chosen } from '@/lib/upload';

/** "Is this yours?": a person says a picture in the shop is theirs and sends proof. Staff read it by hand; nothing changes until they do.
 *  Drawing 2026-12-16, claims. The screen never mentions an amount: what a claimant is paid is agreed with them afterwards, in writing. */
export default function Claim() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { data, error, reload } = useLoad(() => getClaimable(String(id)));
  const [legalName, setLegalName] = useState('');
  const [creditName, setCreditName] = useState('');
  const [phone, setPhone] = useState('');
  const [statement, setStatement] = useState('');
  const [proofs, setProofs] = useState<Chosen[]>([]);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const [sent, setSent] = useState(false);
  const ready = legalName.trim().length >= 3 && statement.trim().length >= 10 && proofs.length > 0 && ok;
  const choose = async () => {
    setSays('');
    try { const got = await pickFiles(true, true); setProofs((old) => [...old, ...got].slice(0, 5)); }
    catch (e) { setSays(`The phone would not open its file chooser. ${problemOf(e, '')}`.trim()); }
  };
  const send = async () => {
    setBusy(true); setSays('');
    try { await sendClaim(String(id), { legalName: legalName.trim(), creditName: creditName.trim(), phone: phone.trim(), statement: statement.trim(), proofs }); setSent(true); }
    catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Is this yours?">
      <Loaded data={data} error={error} reload={reload}>
        {(d) => sent ? (
          <View style={{ gap: 12 }}>
            <Card>
              <Text weight={900} size={16}>We have your claim</Text>
              <Text color="muted" size={13} weight={500}>A person at Uncollos reads every claim and its documents by hand. We aim to answer within five working days. We will tell you here and in your notifications. Nothing about the piece changes until we have looked.</Text>
            </Card>
            <Button label="See my claims" onPress={() => router.replace('/claims' as Href)} />
          </View>
        ) : !d.canClaim ? (
          <View style={{ gap: 12 }}>
            <Note>{d.whyNot}</Note>
            {d.mine ? <Button label="See my claims" onPress={() => router.replace('/claims' as Href)} /> : null}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Note>Uncollos frames pictures that are found online. If you made this one, tell us. You send proof, we read it by hand, and if we accept it we contact you to agree together what happens next, in writing. That can be your name shown with the piece, the piece shown and not sold, taking it down, or something else. We are not trying to silence anyone.</Note>
            <Field placeholder="Your full legal name (only our staff see it)" value={legalName} onChangeText={setLegalName} maxLength={120} />
            <Field placeholder="Name to show with the piece, if you want one" value={creditName} onChangeText={setCreditName} maxLength={80} />
            <Field placeholder="Phone number, if you are happy for us to call" value={phone} onChangeText={setPhone} maxLength={40} keyboardType="phone-pad" />
            <Field placeholder="How is this piece yours? When and where did you make or first publish it?" value={statement} onChangeText={setStatement} maxLength={1500} multiline />
            <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 12, gap: 8 }}>
              <Text weight={800} size={13}>Proof that it is yours</Text>
              <Text color="muted" size={11} weight={500}>For example an official copyright certificate, the original working files, a signed agreement or an earlier publication. Pictures or PDFs, up to 5. Only our staff can open them.</Text>
              {proofs.map((p, i) => (
                <View key={`${p.uri}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card, borderRadius: 12, padding: 10 }}>
                  <Text size={12} weight={700} style={{ flex: 1 }} lines={1}>{p.name}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`} hitSlop={8} onPress={() => setProofs((old) => old.filter((_, j) => j !== i))}><Text size={11} weight={800} color="muted">Remove</Text></Pressable>
                </View>
              ))}
              {proofs.length < 5 ? <Button label={proofs.length ? 'Add another document' : 'Add a document'} variant="soft" height={42} onPress={choose} /> : null}
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} accessibilityLabel="I am the sole owner of this piece" onPress={() => { tap(); setOk((v) => !v); }}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: ok ? c.accent : c.muted, backgroundColor: ok ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                {ok ? <Icon name="check" size={14} color="artInk" /> : null}
              </View>
              <Text size={13} weight={600} style={{ flex: 1 }}>I am the sole owner of this piece. I understand a false claim is refused and anything given because of it can be taken back.</Text>
            </Pressable>
            <Says text={says} />
            <Button label={busy ? 'Sending…' : 'Send my claim'} disabled={!ready || busy} onPress={send} />
          </View>
        )}
      </Loaded>
    </Page>
  );
}
