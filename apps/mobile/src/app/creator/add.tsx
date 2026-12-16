import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Page, Says, problemOf } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text, tap } from '@/components/ui';
import { addPiece, pickFiles } from '@/lib/creators';
import { useTheme } from '@/lib/theme';
import type { Chosen } from '@/lib/upload';

/** Adding one piece with proof that it is the creator's. Staff look at it by hand before anything shows. */
export default function AddPiece() {
  const router = useRouter();
  const { c } = useTheme();
  const [art, setArt] = useState<Chosen | null>(null);
  const [title, setTitle] = useState('');
  const [wants, setWants] = useState<'sell' | 'show'>('sell');
  const [proofs, setProofs] = useState<Chosen[]>([]);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const ready = !!art && title.trim().length >= 2 && proofs.length > 0 && ok;
  const choose = async (what: 'art' | 'proof') => {
    setSays('');
    try {
      const got = await pickFiles(what === 'proof', what === 'proof');
      if (what === 'art') { if (got[0]) setArt(got[0]); } else setProofs((old) => [...old, ...got].slice(0, 5));
    } catch (e) { setSays(`The phone would not open its file chooser. ${problemOf(e, '')}`.trim()); }
  };
  const send = async () => {
    if (!art) return;
    setBusy(true); setSays('');
    try { const piece = await addPiece({ art, title: title.trim(), wants, proofs }); router.replace(`/creator/piece/${piece.id}` as Href); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Add a piece">
      <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 12, gap: 8 }}>
        <Text weight={800} size={13}>Your picture</Text>
        <Text color="muted" size={11} weight={500}>Use the largest file you have, so the print is sharp. JPEG, PNG or WebP.</Text>
        {art ? <Image source={{ uri: art.uri }} resizeMode="cover" style={{ width: '100%', height: 170, borderRadius: 12, backgroundColor: c.card }} accessibilityLabel="Your picture" /> : null}
        <Button label={art ? 'Choose a different picture' : 'Choose your picture'} variant="soft" height={42} onPress={() => choose('art')} />
      </View>
      <Field placeholder="Title of the piece" value={title} onChangeText={setTitle} maxLength={80} />
      <Text weight={800} size={13}>What do you want?</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Sell it, framed" on={wants === 'sell'} onPress={() => setWants('sell')} />
        <Chip label="Show it, do not sell" on={wants === 'show'} onPress={() => setWants('show')} />
      </View>
      <Note>{wants === 'sell' ? 'You set your own prices once you have added the piece. What you earn from each sale is agreed with you in writing. Uncollos adds the frame and delivery.' : 'It is shown on your artist page with your name, with no price and no Add to cart.'}</Note>
      <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 12, gap: 8 }}>
        <Text weight={800} size={13}>Proof that it is yours</Text>
        <Text color="muted" size={11} weight={500}>For example an official copyright certificate, the original working files, a signed agreement or an earlier publication. Pictures or PDFs, up to 5. Only our staff can open them.</Text>
        {proofs.map((p, i) => (
          <View key={`${p.uri}${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.card, borderRadius: 12, padding: 10 }}>
            <Text size={12} weight={700} style={{ flex: 1 }} lines={1}>{p.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${p.name}`} hitSlop={8} onPress={() => setProofs((old) => old.filter((_, j) => j !== i))}><Text size={11} weight={800} color="muted">Remove</Text></Pressable>
          </View>
        ))}
        {proofs.length < 5 ? <Button label={proofs.length ? 'Add another document' : 'Add a document'} variant="soft" height={42} onPress={() => choose('proof')} /> : null}
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} accessibilityLabel="I am the sole owner of this piece and I have the right to offer it" onPress={() => { tap(); setOk((v) => !v); }}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: ok ? c.accent : c.muted, backgroundColor: ok ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
          {ok ? <Icon name="check" size={14} color="artInk" /> : null}
        </View>
        <Text size={13} weight={600} style={{ flex: 1 }}>I am the sole owner of this piece and I have the right to offer it. I understand a false claim is removed and anything paid because of it can be taken back.</Text>
      </Pressable>
      <Says text={says} />
      <Button label={busy ? 'Sending…' : 'Send for review'} disabled={!ready || busy} onPress={send} />
    </Page>
  );
}
