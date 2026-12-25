import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from './icons';
import { Button, Note, Text, money, tap } from './ui';
import { Cancelled, buy, canPay, canSave, saveToPhone, shareMeme, type Kind, type Meme, type MemePack } from '@/lib/memes';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

// The pieces the Memes screens share: a meme tile, a pack tile (a little stack), and the Buy / Save / Share buttons.
// Prices are the server's; nothing is added up here.

function PriceTag({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <View style={{ position: 'absolute', top: 7, right: 7, backgroundColor: c.scrim, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text weight={800} size={10} color="scrimInk">{text}</Text>
    </View>
  );
}

export function MemeTile({ meme, onPress }: { meme: Meme; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${meme.title}, ${meme.owned ? 'yours' : money(meme.price)}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft, aspectRatio: Math.max(0.6, Math.min(1.6, meme.ratio[0] / meme.ratio[1])) }}>
        <Image source={{ uri: meme.previewUrl }} contentFit="cover" transition={200} cachePolicy="memory-disk" recyclingKey={meme.previewUrl} style={{ flex: 1 }} accessibilityLabel={meme.title} />
        <PriceTag text={meme.owned ? 'Yours' : money(meme.price)} />
      </View>
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{meme.title}</Text>
    </Pressable>
  );
}

export function PackTile({ pack, onPress }: { pack: MemePack; onPress: () => void }) {
  const { c } = useTheme();
  const covers = pack.covers.slice(0, 4);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${pack.title}, a pack of ${pack.count} memes, ${pack.owned ? 'yours' : money(pack.price)}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ paddingTop: 8, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <View style={{ position: 'absolute', top: 0, left: 12, right: 12, height: 20, borderRadius: 12, backgroundColor: c.soft, borderWidth: 1, borderColor: c.line }} />
      <View style={{ position: 'absolute', top: 4, left: 6, right: 6, height: 20, borderRadius: 12, backgroundColor: c.soft, borderWidth: 1, borderColor: c.line }} />
      <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft, aspectRatio: 1, flexDirection: 'row', flexWrap: 'wrap' }}>
        {covers.map((u) => <Image key={u} source={{ uri: u }} contentFit="cover" cachePolicy="memory-disk" style={{ width: covers.length === 1 ? '100%' : '50%', height: covers.length <= 2 ? '100%' : '50%' }} />)}
        <PriceTag text={pack.owned ? 'Yours' : money(pack.price)} />
      </View>
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{pack.title}</Text>
      <Text weight={500} size={11} color="muted">{pack.count} memes</Text>
    </Pressable>
  );
}

/** Buy (Google Play), or once it is yours, Save to photos and Share. `ids` are the memes it gives. */
export function MemeActions({ kind, itemId, productId, price, owned, ids, buying, onBought }: {
  kind: Kind; itemId: string; productId: string; price: number; owned: boolean; ids: string[]; buying: boolean; onBought: (ids: string[]) => void;
}) {
  const [busy, setBusy] = useState<'' | 'buy' | 'save' | 'share'>('');
  const [said, setSaid] = useState('');
  const run = async (what: 'buy' | 'save' | 'share', job: () => Promise<void>) => {
    setBusy(what); setSaid('');
    try { await job(); } catch (e) {
      if (!(e instanceof Cancelled)) setSaid(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
    setBusy('');
  };
  if (owned) {
    if (!canSave()) return <Note>This is yours. Update Uncollos from Google Play to save it to your phone.</Note>;
    return (
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={busy === 'save' ? 'Saving…' : ids.length > 1 ? 'Save all to photos' : 'Save to photos'} icon={<Icon name="download" size={18} />} disabled={!!busy} style={{ flex: 1 }}
            onPress={() => run('save', async () => { await saveToPhone(ids); Alert.alert('Saved', ids.length > 1 ? `${ids.length} memes are in your photos.` : 'The meme is in your photos.'); })} />
          {ids.length === 1 ? (
            <Button label={busy === 'share' ? 'Opening…' : 'Share'} variant="line" icon={<Icon name="share" size={18} />} disabled={!!busy} style={{ flex: 1 }}
              onPress={() => run('share', () => shareMeme(ids[0]))} />
          ) : null}
        </View>
        {said ? <Text color="bad" size={12}>{said}</Text> : null}
      </View>
    );
  }
  if (!buying) return <Button label={`Buy · ${money(price)} · Soon`} disabled />;
  if (!canPay()) return <Note>Update Uncollos from Google Play to buy memes.</Note>;
  return (
    <View style={{ gap: 8 }}>
      <Button label={busy === 'buy' ? 'Waiting for Google Play…' : `${kind === 'pack' ? 'Buy the pack' : 'Buy'} · ${money(price)}`} disabled={!!busy}
        onPress={() => run('buy', async () => onBought(await buy(kind, itemId, productId)))} />
      <Text color="muted" size={11} align="center">Paid through Google Play. The clean picture is yours to keep.</Text>
      {said ? <Text color="bad" size={12} align="center">{said}</Text> : null}
    </View>
  );
}
