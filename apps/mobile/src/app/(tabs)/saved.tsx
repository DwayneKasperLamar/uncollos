import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { FurnitureCard, SectionHead } from '@/components/Shop';
import { Text } from '@/components/ui';
import { getArtwork, getFurniture } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import type { Artwork, Furniture } from '@/lib/types';

// A saved piece of furniture is kept as "f:<id>"; everything else is art.
type Found = { art: Artwork } | { piece: Furniture };

async function find(key: string): Promise<Found | null> {
  if (key.startsWith('f:')) {
    const piece = await getFurniture(key.slice(2));
    return piece ? { piece } : null;
  }
  const art = await getArtwork(key);
  return art ? { art } : null;
}

export default function Saved() {
  const router = useRouter();
  const { saved, toggleSaved } = useStore();
  // Only the saved things are asked for, one by one (the shelves are paged, so "everything" is not at hand). Each is asked once.
  const [byKey, setByKey] = useState<Record<string, Found>>({});
  const asked = useRef(new Set<string>());
  const [visit, setVisit] = useState(0); // each return asks again, so prices are today's
  useRefreshOnReturn(() => { asked.current.clear(); setVisit((v) => v + 1); });
  useEffect(() => {
    const missing = saved.filter((k) => !asked.current.has(k));
    missing.forEach((k) => asked.current.add(k));
    if (!missing.length) return;
    void Promise.all(missing.map((k) => find(k).catch(() => { asked.current.delete(k); return null; })))
      .then((found) => setByKey((old) => ({ ...old, ...Object.fromEntries(missing.flatMap((k, i) => (found[i] ? [[k, found[i]]] : []))) })));
  }, [saved, visit]);
  const found = saved.map((k) => byKey[k]).filter((x): x is Found => !!x);
  const art = found.flatMap((x) => ('art' in x ? [x.art] : []));
  const pieces = found.flatMap((x) => ('piece' in x ? [x.piece] : []));

  const furniture = pieces.length ? (
    <View style={{ gap: 10, paddingBottom: 14, marginHorizontal: -8 }}>
      <SectionHead title="Furniture" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {pieces.map((p) => <FurnitureCard key={p.id} piece={p} onPress={() => router.push({ pathname: '/furniture/[id]', params: { id: p.id } } as unknown as Href)} />)}
      </ScrollView>
    </View>
  ) : null;

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
        <Text weight={800} size={24} accessibilityRole="header">Saved</Text>
        {saved.length > 0 && <Text color="muted" size={12}>{saved.length} saved</Text>}
      </View>
      {saved.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 8, paddingHorizontal: 40 }}>
          <Icon name="bookmark" size={40} color="muted" />
          <Text weight={800} size={16}>Nothing saved yet</Text>
          <Text color="muted" size={12} weight={500} align="center">Tap the bookmark on any piece and it will wait for you here.</Text>
        </View>
      ) : art.length === 0 ? (
        <View style={{ paddingHorizontal: 8 }}>{furniture}</View>
      ) : (
        <Masonry items={art} saved={saved} header={furniture} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
      )}
    </Screen>
  );
}
