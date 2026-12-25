import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { GridPaper, MemeFolder, MemeSquare } from '@/components/MemeFolders';
import { Screen } from '@/components/Screen';
import { Button, Chip, RoundButton, Text } from '@/components/ui';
import { getMemeShop, keepShop, loadOwned, settleUnfinished, type Meme, type MemePack, type MemeShop } from '@/lib/memes';
import { navScroll } from '@/lib/nav';

/** The Memes tab: packs as colour folders on squared paper, then single memes in a square grid. Tap one to buy, or to save it if it is yours. */
export default function Memes() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [shop, setShop] = useState<MemeShop | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [offline, setOffline] = useState(false);
  const [pick, setPick] = useState('All');
  const [refreshing, setRefreshing] = useState(false);
  const [shown, setShown] = useState(0); // goes up each time the tab opens, so the folders hop again
  const [leap, setLeap] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    setOffline(false);
    try {
      const [s, mine] = await Promise.all([getMemeShop(), loadOwned()]);
      keepShop(s); setShop(s); setOwned(new Set(mine));
      // A payment Google took but the app never finished: count it now, then show it as yours.
      if (await settleUnfinished()) setOwned(new Set(await loadOwned()));
    } catch { setOffline(true); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); setShown((n) => n + 1); }, [load]));

  const mark = (m: Meme): Meme => ({ ...m, owned: owned.has(m.id) });
  const markPack = (p: MemePack): MemePack => ({ ...p, owned: p.memeIds.every((i) => owned.has(i)) });
  const packs = shop?.packs.map(markPack) ?? [];
  const singles = (shop?.memes ?? []).filter((m) => pick === 'All' || m.category === pick).map(mark);
  const chips = ['All', ...(shop?.categories ?? [])];
  const folderW = Math.floor((width - 16 * 2 - 14) / 2);
  const tile = Math.floor((width - 16 * 2 - 8 * 2) / 3);

  const openPack = (p: MemePack) => {
    setLeap((l) => ({ ...l, [p.id]: (l[p.id] ?? 0) + 1 }));
    setTimeout(() => router.push({ pathname: '/meme-pack/[id]', params: { id: p.id } } as unknown as Href), 260); // let the memes leap first
  };

  return (
    <Screen bottom={false}>
      <GridPaper />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 }}>
        <Text weight={900} size={38} style={{ letterSpacing: -1.4 }} accessibilityRole="header">Memes</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {packs.length ? <Text weight={600} size={14}>{packs.length} {packs.length === 1 ? 'pack' : 'packs'}</Text> : null}
          <RoundButton label="My memes" size={42} onPress={() => router.push('/my-memes' as Href)}><Icon name="smile" size={20} /></RoundButton>
        </View>
      </View>

      {offline && !shop ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 10, paddingHorizontal: 40 }}>
          <Icon name="wifiOff" size={40} color="muted" />
          <Text weight={800} size={16}>You are offline</Text>
          <Button label="Try again" variant="soft" height={42} onPress={() => void load()} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : shop && !packs.length && !shop.memes.length ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 8, paddingHorizontal: 40 }}>
          <Icon name="smile" size={40} color="muted" />
          <Text weight={800} size={16}>No memes yet</Text>
          <Text color="muted" size={12} weight={500} align="center">The first ones are on their way. Check back soon.</Text>
        </View>
      ) : (
        <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130, gap: 18 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
          {!shop ? (
            <View style={{ flexDirection: 'row', gap: 14 }}>{[0, 1].map((i) => <View key={i} style={{ width: folderW, height: folderW * 0.9, borderRadius: 16, opacity: 0.3 }} />)}</View>
          ) : null}
          {packs.length ? (
            <View key={`packs-${shown}`} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 22, paddingTop: 6 }}>
              {packs.map((p, i) => <MemeFolder key={p.id} pack={p} index={i} width={folderW} leap={leap[p.id] ?? 0} onPress={() => openPack(p)} />)}
            </View>
          ) : null}

          {shop && shop.memes.length ? (
            <View style={{ gap: 12 }}>
              <Text weight={900} size={22} style={{ letterSpacing: -0.5 }}>Singles</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {chips.map((ch) => <Chip key={ch} label={ch} on={ch === pick} onPress={() => setPick(ch)} />)}
              </ScrollView>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {singles.map((m) => <MemeSquare key={m.id} meme={m} size={tile} onPress={() => router.push({ pathname: '/meme/[id]', params: { id: m.id } } as unknown as Href)} />)}
              </View>
              {!singles.length ? <Text color="muted" size={13} align="center" style={{ paddingTop: 20 }}>Nothing here yet.</Text> : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
