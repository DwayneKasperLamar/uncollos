import { useCallback, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MemeActions } from '@/components/Memes';
import { CollectionHead, MemeSquare, Tabs } from '@/components/MemeFolders';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Chip, Note, Text, money } from '@/components/ui';
import { getMemePack, getMemeShop, keepOwned, loadOwned, ownedNow, type PackDetail } from '@/lib/memes';
import { useTheme } from '@/lib/theme';

/** A pack, laid out like a collection: its picture and name, Memes | Info, chips by kind, every meme in a square grid, and Buy at the bottom. */
export default function PackPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [pack, setPack] = useState<PackDetail | null>(null);
  const [buying, setBuying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [owned, setOwned] = useState<Set<string>>(ownedNow());
  const [tab, setTab] = useState<'memes' | 'info'>('memes');
  const [pick, setPick] = useState('All');
  useFocusEffect(useCallback(() => {
    setFailed(false);
    getMemePack(id).then(setPack).catch(() => setFailed(true));
    getMemeShop().then((s) => setBuying(s.buying)).catch(() => {});
    loadOwned().then((o) => setOwned(new Set(o))).catch(() => {});
  }, [id]));
  const mine = !!pack && pack.memeIds.every((m) => owned.has(m));
  const kinds = pack ? ['All', ...Array.from(new Set(pack.memes.map((m) => m.category).filter(Boolean)))] : ['All'];
  const shown = pack ? pack.memes.filter((m) => pick === 'All' || m.category === pick).map((m) => ({ ...m, owned: owned.has(m.id) })) : [];
  const tile = Math.floor((width - 16 * 2 - 8 * 2) / 3);

  return (
    <Screen bottom={false}>
      <SubHeader title={pack?.title ?? 'Pack'} />
      {!pack ? (
        <Text color="muted" size={13} style={{ padding: 16 }}>{failed ? 'This pack is not available right now.' : 'Loading…'}</Text>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 16, paddingBottom: 200 }} showsVerticalScrollIndicator={false}>
            <CollectionHead uri={pack.covers[0]} title={pack.title} line={`${pack.count} memes · ${mine ? 'yours' : money(pack.price)}`} />
            <Tabs tabs={[{ key: 'memes', label: 'Memes' }, { key: 'info', label: 'Info' }]} on={tab} onPick={setTab} />
            {tab === 'memes' ? (
              <>
                {kinds.length > 2 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {kinds.map((k) => <Chip key={k} label={k} on={k === pick} onPress={() => setPick(k)} />)}
                  </ScrollView>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {shown.map((m) => <MemeSquare key={m.id} meme={m} size={tile} onPress={() => router.push({ pathname: '/meme/[id]', params: { id: m.id } } as unknown as Href)} />)}
                </View>
              </>
            ) : (
              <View style={{ gap: 12 }}>
                {!mine && pack.singlesTotal > pack.price ? (
                  <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, gap: 6, borderWidth: 1, borderColor: c.line }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text color="muted" size={13}>Bought one by one</Text><Text weight={800} size={13}>{money(pack.singlesTotal)}</Text></View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text color="muted" size={13}>As a pack</Text><Text weight={800} size={13}>{money(pack.price)}</Text></View>
                  </View>
                ) : null}
                <Note>The pictures here have “uncollos” written faintly across them. Once you buy the pack, you save the clean pictures to your phone and share them. You get the memes in the pack on the day you buy it.</Note>
                <Text color="muted" size={12}>Paid through Google Play. Bought memes stay in You › My memes, also on a new phone.</Text>
              </View>
            )}
          </ScrollView>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 4, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
            <MemeActions kind="pack" itemId={pack.id} productId={pack.productId} price={pack.price} owned={mine} ids={pack.memeIds} buying={buying}
              onBought={(ids) => { keepOwned(ids); setOwned(new Set([...owned, ...ids])); }} />
          </View>
        </>
      )}
    </Screen>
  );
}
