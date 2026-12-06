import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Whole } from '@/components/Shop';
import { Button, Text, tap } from '@/components/ui';
import { listAlbums, listExamples, listFurniture } from '@/lib/api';
import { artTab } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

type Tile = { name: string; cover?: string | null; count: number; href?: Href };

/** Every category as a picture tile with how much is in it, plus In a room and Furniture when there is any. */
export default function Categories() {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [tiles, setTiles] = useState<Tile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([listAlbums(), listExamples().catch(() => []), listFurniture().catch(() => [])])
      .then(([albums, examples, furniture]) => {
        if (!live) return;
        const list: Tile[] = albums.map((a) => ({ name: a.name, cover: a.covers[0], count: a.count }));
        if (examples.length) list.push({ name: 'In a room', cover: examples[0].thumbUrl ?? examples[0].imageUrl, count: examples.length });
        if (furniture.length) list.push({ name: 'Furniture', cover: furniture[0].pictures[0]?.thumbUrl ?? furniture[0].pictures[0]?.imageUrl, count: furniture.length, href: '/furniture' as Href });
        setTiles(list);
        setFailed(false);
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [tries]);

  const half = (width - 16 * 2 - 10) / 2;
  const open = (t: Tile) => {
    tap();
    if (t.href) router.push(t.href);
    // Back to the tabs, on Art, with this category chosen.
    else router.dismissTo(artTab(t.name));
  };

  return (
    <Screen>
      <SubHeader title="All categories" />
      {failed && !tiles ? (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 80 }}>
          <Text weight={800} size={16}>You are offline</Text>
          <Button label="Try again" variant="soft" height={42} onPress={() => { setFailed(false); setTries((n) => n + 1); }} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16, paddingTop: 4 }} showsVerticalScrollIndicator={false}>
          {tiles === null
            ? [0, 1, 2, 3].map((i) => <View key={i} style={{ width: half, height: 200, borderRadius: radius.card, backgroundColor: c.soft }} />)
            : tiles.map((t) => (
              <Pressable key={t.name} accessibilityRole="button" accessibilityLabel={`${t.name}, ${t.count}`} onPress={() => open(t)} style={({ pressed }) => ({ width: half, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <Whole uri={t.cover} height={200} />
                <Text weight={800} size={13} lines={1} style={{ marginTop: 6 }}>{t.name}</Text>
                <Text weight={500} size={11} color="muted">{t.count}</Text>
              </Pressable>
            ))}
        </ScrollView>
      )}
    </Screen>
  );
}
