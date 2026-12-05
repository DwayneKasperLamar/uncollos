import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '@/components/icons';
import { ExampleMasonry, Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { Button, Chip, GlassFill, Text, tap } from '@/components/ui';
import { listArtworks, listCategories, listExamples } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Artwork, Example } from '@/lib/types';

// The last chip: mock-up pictures (art in a room). It only exists while there is at least one.
const IN_ROOM = 'In a room';

type Status = 'loading' | 'ready' | 'offline';

export default function Home() {
  const router = useRouter();
  const { c } = useTheme();
  const { saved, toggleSaved, cart } = useStore();
  const [cats, setCats] = useState<string[]>(['All']);
  const [cat, setCat] = useState('All');
  const [items, setItems] = useState<Artwork[]>([]);
  const [examples, setExamples] = useState<Example[]>([]);
  const [status, setStatus] = useState<Status>('loading');

  const load = useCallback(
    (category: string) =>
      // Examples are a bonus: if asking for them fails, the shelves still show.
      Promise.all([category === IN_ROOM ? Promise.resolve(null) : listArtworks(category), listCategories(), listExamples().catch(() => [] as Example[])])
        .then(([list, categories, ex]) => { if (list) setItems(list); setCats(['All', ...categories]); setExamples(ex); setStatus('ready'); })
        .catch(() => setStatus('offline')),
    [],
  );
  useEffect(() => { void load('All'); }, [load]);
  const pick = (category: string) => { setCat(category); setStatus('loading'); void load(category); };

  const count = cart.reduce((a, l) => a + l.qty, 0);

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('../../../assets/images/logo.png')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent }} accessibilityLabel="Uncollos logo" />
          <Text weight={800} size={20}>Uncollos</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open cart, ${count} items`} onPress={() => { tap(); router.push('/cart'); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
          <GlassFill round={20} />
          <View pointerEvents="none"><Icon name="bag" size={19} /></View>
          {count > 0 && (
            <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
              <Text weight={800} size={10} color="onPrimary">{count}</Text>
            </View>
          )}
        </Pressable>
      </View>
      <View style={{ height: 46 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: 'center' }}>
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
      ) : status === 'loading' && (cat === IN_ROOM ? examples : items).length === 0 ? (
        <Skeleton />
      ) : (cat === IN_ROOM ? examples : items).length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 80, gap: 6 }}>
          <Text weight={800} size={15}>Nothing here yet</Text>
          <Text color="muted" size={12} weight={500}>No art in this category. Try another one.</Text>
        </View>
      ) : cat === IN_ROOM ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <ExampleMasonry items={examples} onOpen={(e) => router.push({ pathname: '/example/[id]', params: { id: e.id } })} />
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <Masonry items={items} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
        </ScrollView>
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
