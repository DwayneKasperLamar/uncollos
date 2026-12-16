import { useEffect, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, Loaded, Page, Pill, Says, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text } from '@/components/ui';
import { getMyCreator, getPiecePrices, setPiecePrices, stageWords, withdrawPiece, type Piece, type SizePrice } from '@/lib/creators';
import { useTheme } from '@/lib/theme';

/** One of the creator's pieces: where its review stands, what staff wrote back, the creator's own prices, and taking it off sale. */
export default function PiecePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useLoad(getMyCreator);
  const piece = data?.pieces.find((p) => p.id === id) ?? null;
  return (
    <Page title="Your piece">
      <Loaded data={data} error={error} reload={reload}>
        {() => piece ? <Body piece={piece} reload={reload} /> : <Note>We could not find that piece.</Note>}
      </Loaded>
    </Page>
  );
}

function Body({ piece, reload }: { piece: Piece; reload: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const open = piece.stage !== 'declined' && piece.stage !== 'withdrawn';
  const sells = piece.wants === 'sell' && open;
  const [sizes, setSizes] = useState<SizePrice[] | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!sells) return;
    getPiecePrices(piece.id).then((s) => { setSizes(s); setTyped(Object.fromEntries(s.map((x) => [x.sizeId, x.amount ? String(x.amount) : '']))); }).catch((e) => setSays(problemOf(e)));
  }, [piece.id, sells]);
  const save = async () => {
    setBusy(true); setSays(''); setSaved(false);
    try {
      const cells = (sizes ?? []).map((s) => { const n = Number((typed[s.sizeId] ?? '').replace(/[^0-9]/g, '')); return { sizeId: s.sizeId, amount: n > 0 ? n : null }; });
      setSizes(await setPiecePrices(piece.id, cells)); setSaved(true); reload();
    } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  const withdraw = () => Alert.alert('Take this piece off?', 'It will no longer be shown or sold. Orders already paid for are still made and delivered.', [
    { text: 'Keep it', style: 'cancel' },
    { text: 'Take it off', style: 'destructive', onPress: async () => { try { await withdrawPiece(piece.id); router.back(); } catch (e) { setSays(problemOf(e)); } } },
  ]);
  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {piece.imageUrl ? <Image source={{ uri: piece.imageUrl }} resizeMode="cover" style={{ width: 70, height: 88, borderRadius: 10, backgroundColor: c.soft }} accessibilityLabel={piece.title} /> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Text weight={900} size={16}>{piece.title}</Text>
            <View style={{ flexDirection: 'row' }}><Pill label={stageWords[piece.stage]} on={piece.stage === 'listed' || piece.stage === 'showcase'} /></View>
            <Text color="muted" size={11} weight={600}>{piece.wants === 'show' ? 'You asked for it to be shown, not sold.' : 'You asked for it to be sold.'}</Text>
          </View>
        </View>
        {piece.note ? <><Text weight={800} size={12}>From Uncollos</Text><Text size={13} weight={500}>{piece.note}</Text></> : null}
        {piece.stage === 'review' ? <Text color="muted" size={12} weight={500}>We are looking at your proof. You will be told here and in your notifications.</Text> : null}
        {piece.stage === 'more' ? <Text color="muted" size={12} weight={500}>We need a little more before we can go on. Write to us on the address on our website.</Text> : null}
      </Card>
      {sells ? (
        <Card>
          <Text weight={800} size={14}>Your prices</Text>
          <Text color="muted" size={12} weight={500}>One price per size, in naira. Leave a size empty to not sell it. Uncollos adds the frame and delivery. A piece with no price is not shown in the shop.</Text>
          {sizes === null ? <Text color="muted" size={12}>Loading sizes…</Text> : sizes.map((s) => (
            <View key={s.sizeId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text weight={700} size={13} style={{ width: 96 }}>{s.label}</Text>
              <Field placeholder="₦ price" keyboardType="number-pad" value={typed[s.sizeId] ?? ''} onChangeText={(v) => { setSaved(false); setTyped((t) => ({ ...t, [s.sizeId]: v.replace(/[^0-9]/g, '') })); }} maxLength={9} style={{ flex: 1, height: 44 }} accessibilityLabel={`Price for ${s.label}`} />
            </View>
          ))}
          <Says text={says} />
          {saved ? <Text size={12} weight={700} color="good">Saved.</Text> : null}
          <Button label={busy ? 'Saving…' : 'Save my prices'} disabled={busy || sizes === null} onPress={save} />
        </Card>
      ) : <Says text={says} />}
      {open ? <Button label="Take this piece off" variant="line" height={44} onPress={withdraw} /> : null}
    </View>
  );
}
