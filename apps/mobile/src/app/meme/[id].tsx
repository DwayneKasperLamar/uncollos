import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { MemeActions } from '@/components/Memes';
import { CollectionHead, MemeSquare, Tabs } from '@/components/MemeFolders';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Note, Text, money } from '@/components/ui';
import { getMemeShop, getMyMemes, keepOwned, keepShop, keptShop, loadOwned, ownedNow, type Meme, type MemeShop } from '@/lib/memes';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

/** One meme, laid out like a collection page: its picture and name, then the picture large with Buy, or Save and Share once it is yours,
 *  and more of the same kind under More | Info. */
export default function MemePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [shop, setShop] = useState<MemeShop | null>(keptShop());
  const [owned, setOwned] = useState<Set<string>>(ownedNow());
  const [bought, setBought] = useState<Meme[]>([]);
  const [tab, setTab] = useState<'more' | 'info'>('more');
  useEffect(() => {
    if (!shop) getMemeShop().then((s) => { keepShop(s); setShop(s); }).catch(() => {});
    loadOwned().then((o) => setOwned(new Set(o))).catch(() => {});
    getMyMemes().then(setBought).catch(() => {}); // a meme since taken out of the shop is still yours
  }, [shop]);
  const meme = shop?.memes.find((m) => m.id === id) ?? bought.find((m) => m.id === id);
  const mine = !!meme && owned.has(meme.id);
  const more = meme && shop ? shop.memes.filter((m) => m.id !== meme.id && m.category === meme.category).slice(0, 12).map((m) => ({ ...m, owned: owned.has(m.id) })) : [];
  const tile = Math.floor((width - 16 * 2 - 8 * 2) / 3);

  return (
    <Screen>
      <SubHeader title="Meme" />
      {!meme ? (
        <Text color="muted" size={13} style={{ padding: 16 }}>{shop ? 'This meme is no longer in the shop. If you bought it, it is in You › My memes.' : 'Loading…'}</Text>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
          <CollectionHead uri={meme.previewUrl} title={meme.title} line={`${meme.category || 'Meme'} · ${mine ? 'yours' : money(meme.price)}`} />
          <View style={{ borderRadius: radius.card + 8, overflow: 'hidden', backgroundColor: c.soft, aspectRatio: Math.max(0.6, Math.min(1.6, meme.ratio[0] / meme.ratio[1])) }}>
            <Image source={{ uri: meme.previewUrl }} contentFit="contain" transition={200} cachePolicy="memory-disk" style={{ flex: 1 }} accessibilityLabel={meme.title} />
          </View>
          <MemeActions kind="meme" itemId={meme.id} productId={meme.productId} price={meme.price} owned={mine} ids={[meme.id]} buying={!!shop?.buying}
            onBought={(ids) => { keepOwned(ids); setOwned(new Set([...owned, ...ids])); }} />
          <Tabs tabs={[{ key: 'more', label: meme.category ? `More ${meme.category}` : 'More' }, { key: 'info', label: 'Info' }]} on={tab} onPick={setTab} />
          {tab === 'more' ? (
            more.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {more.map((m) => <MemeSquare key={m.id} meme={m} size={tile} onPress={() => router.replace({ pathname: '/meme/[id]', params: { id: m.id } } as unknown as Href)} />)}
              </View>
            ) : <Text color="muted" size={13} align="center" style={{ paddingTop: 10 }}>No more of this kind yet.</Text>
          ) : (
            <Note>{mine ? 'Yours. The clean picture, without the faint word, is what you save and share.' : 'The picture here has “uncollos” written faintly across it. Buy it to save the clean picture to your phone and share it. Paid through Google Play.'}</Note>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
