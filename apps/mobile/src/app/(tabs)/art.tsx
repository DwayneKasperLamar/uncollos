import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/icons';
import { ExampleMasonry, Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { BagButton } from '@/components/Shop';
import { Button, Chip, GlassFill, Text, tap } from '@/components/ui';
import { listArtworks, listCategories, listExamples } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { useTheme } from '@/lib/theme';
import type { Artwork, Example } from '@/lib/types';

// The last chip: mock-up pictures (art in a room). It only exists while there is at least one.
const IN_ROOM = 'In a room';

type Status = 'loading' | 'ready' | 'offline';

/** All the art: a row of categories, then two uneven columns. */
export default function Art() {
  const router = useRouter();
  // Home and All categories send the chosen category here; `at` makes choosing the same one again count.
  const { cat: asked, at } = useLocalSearchParams<{ cat?: string; at?: string }>();
  const { saved, toggleSaved } = useStore();
  const [cats, setCats] = useState<string[]>(['All']);
  const [cat, setCat] = useState('All');
  const [items, setItems] = useState<Artwork[]>([]);
  const [next, setNext] = useState<number | null>(null); // where the following page starts; null = nothing more to load
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [examples, setExamples] = useState<Example[]>([]);
  const [status, setStatus] = useState<Status>('loading');
  // Answers that arrive after the person has already picked another category are ignored.
  const request = useRef(0);

  const load = useCallback((category: string) => {
    const mine = ++request.current;
    // Examples are a bonus: if asking for them fails, the shelves still show.
    return Promise.all([category === IN_ROOM ? Promise.resolve(null) : listArtworks(category), listCategories(), listExamples().catch(() => [] as Example[])])
      .then(([page, categories, ex]) => {
        if (mine !== request.current) return;
        if (page) { setItems(page.items); setNext(page.next); }
        setCats(['All', ...categories]); setExamples(ex); setStatus('ready');
      })
      .catch(() => { if (mine === request.current) setStatus('offline'); })
      .finally(() => { if (mine === request.current) setRefreshing(false); });
  }, []);
  const pick = useCallback((category: string) => { setCat(category); setItems([]); setStatus('loading'); setNext(null); void load(category); }, [load]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { pick(asked || 'All'); }, [asked, at, pick]);

  // The next page, when the person scrolls near the end of what is loaded.
  const more = () => {
    if (next === null || loadingMore || cat === IN_ROOM || status !== 'ready') return;
    const mine = request.current;
    setLoadingMore(true);
    listArtworks(cat, next)
      .then((page) => { if (mine !== request.current) return; setItems((old) => [...old, ...page.items.filter((a) => !old.some((o) => o.id === a.id))]); setNext(page.next); })
      .catch(() => {}) // a failed page just stops here; scrolling to the end again tries once more
      .finally(() => setLoadingMore(false));
  };

  // Coming back: the prices on screen are read again, without losing the place in the list.
  useRefreshOnReturn(() => {
    if (cat === IN_ROOM || status !== 'ready') return;
    const mine = request.current;
    listArtworks(cat).then((page) => {
      if (mine !== request.current) return;
      if (items.length <= page.items.length) { setItems(page.items); setNext(page.next); return; }
      const now = new Map(page.items.map((a) => [a.id, a]));
      setItems((old) => old.map((a) => now.get(a.id) ?? a));
    }).catch(() => {});
  });

  // Android's back button: inside a category it goes back to All.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (cat === 'All') return false;
        pick('All');
        return true;
      });
      return () => sub.remove();
    }, [cat, pick]),
  );

  const shown = cat === IN_ROOM ? examples : items;

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        <Text weight={800} size={24} accessibilityRole="header">Art</Text>
        <BagButton />
      </View>
      <View style={{ height: 46 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: 'center' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="All categories" onPress={() => { tap(); router.push('/categories' as Href); }} style={{ width: 40, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
            <GlassFill round={18} />
            <View pointerEvents="none"><Icon name="grid" size={17} /></View>
          </Pressable>
          {[...cats, ...(examples.length ? [IN_ROOM] : [])].map((k) => <Chip key={k} label={k} on={k === cat} onPress={() => pick(k)} />)}
        </ScrollView>
      </View>

      {status === 'offline' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 }}>
          <Icon name="wifiOff" size={40} color="muted" />
          <Text weight={800} size={16}>You are offline</Text>
          <Text color="muted" size={12} weight={500} align="center">Art you already opened is still here. New art needs a connection.</Text>
          <Button label="Try again" variant="soft" height={42} onPress={() => { setStatus('loading'); void load(cat); }} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : status === 'loading' && shown.length === 0 ? (
        <Skeleton />
      ) : shown.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 80, gap: 6 }}>
          <Text weight={800} size={15}>Nothing here yet</Text>
          <Text color="muted" size={12} weight={500}>No art in this category. Try another one.</Text>
        </View>
      ) : cat === IN_ROOM ? (
        <ExampleMasonry items={examples} onOpen={(e) => router.push({ pathname: '/example/[id]', params: { id: e.id } })} />
      ) : (
        <Masonry
          items={items} saved={saved}
          onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)}
          onEndReached={more} loadingMore={loadingMore}
          refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(cat); }}
        />
      )}
    </Screen>
  );
}

function Skeleton() {
  const { c } = useTheme();
  const o = useSharedValue(0.55);
  useEffect(() => { o.value = withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0.55, { duration: 650 })), -1); }, [o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  const col = (hs: number[]) => <View style={{ flex: 1, gap: 14 }}>{hs.map((h, i) => <Animated.View key={i} style={[{ height: h, borderRadius: 14, backgroundColor: c.soft }, st]} />)}</View>;
  return <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 4 }} accessibilityLabel="Loading art">{col([200, 140, 180])}{col([150, 210, 130])}</View>;
}
