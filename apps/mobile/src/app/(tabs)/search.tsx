import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { ArtImage } from '@/components/ArtImage';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { FurnitureCard } from '@/components/Shop';
import { Field, Text, tap } from '@/components/ui';
import { listArtworks, listCategories, listFurniture, searchArtworks } from '@/lib/api';
import { useStore } from '@/lib/store';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import type { Artwork, Furniture } from '@/lib/types';

export default function Search() {
  const router = useRouter();
  const { c } = useTheme();
  const { saved, toggleSaved } = useStore();
  const [q, setQ] = useState('');
  const [cats, setCats] = useState<{ name: string; art?: Artwork }[]>([]);
  const [found, setFound] = useState<Artwork[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const results = q.trim() ? found : null;
  // Furniture is a short list, so it is matched here, by name or kind.
  const [furniture, setFurniture] = useState<Furniture[]>([]);
  useEffect(() => { listFurniture().then(setFurniture).catch(() => {}); }, []);
  const word = q.trim().toLowerCase();
  const pieces = word ? furniture.filter((f) => `${f.name} ${f.category} furniture`.toLowerCase().includes(word)) : [];

  // One picture per category for its tile: asked for exactly (one small request each) rather than loading the whole shop to look through it.
  useEffect(() => {
    listCategories()
      .then((names) => Promise.all(names.map((name) => listArtworks(name, 0, 1).then((p) => ({ name, art: p.items[0] })).catch(() => ({ name, art: undefined })))))
      .then(setCats)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!q.trim()) return;
    let current = true;
    const t = setTimeout(() => {
      searchArtworks(q).then((p) => { if (current) { setFound(p.items); setNext(p.next); } }).catch(() => { if (current) { setFound([]); setNext(null); } });
    }, 250);
    return () => { current = false; clearTimeout(t); };
  }, [q]);
  const more = () => {
    if (next === null || loadingMore) return;
    const asked = q;
    setLoadingMore(true);
    searchArtworks(asked, next)
      .then((p) => { if (asked === q) { setFound((old) => [...old, ...p.items.filter((a) => !old.some((o) => o.id === a.id))]); setNext(p.next); } })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  };

  // Android's back button: with words typed it clears them (back to the categories); with none it goes on as usual.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!q) return false;
        setQ('');
        return true;
      });
      return () => sub.remove();
    }, [q]),
  );
  const open = (a: Artwork) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } });

  return (
    <Screen bottom={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        <Text weight={800} size={24} accessibilityRole="header">Search</Text>
        <View>
          <Field placeholder="Search art, albums, furniture" value={q} onChangeText={setQ} returnKeyType="search" autoCapitalize="none" style={{ paddingLeft: 42 } as never} />
          <View style={{ position: 'absolute', left: 14, top: 16 }} pointerEvents="none"><Icon name="search" size={18} color="muted" /></View>
        </View>
      </View>
      {results ? (
        results.length === 0 && pieces.length === 0 ? (
          <Text color="muted" size={13} weight={500} align="center" style={{ marginTop: 40 }}>Nothing matches &ldquo;{q}&rdquo;. Try another word.</Text>
        ) : (
          <View style={{ flex: 1, marginTop: 12 }}>
            {pieces.length > 0 && (
              <View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12, gap: 8 }}>
                  {pieces.map((p) => <FurnitureCard key={p.id} piece={p} onPress={() => router.push({ pathname: '/furniture/[id]', params: { id: p.id } } as unknown as Href)} />)}
                </ScrollView>
              </View>
            )}
            <Masonry items={results} saved={saved} onOpen={open} onToggleSave={(a) => toggleSaved(a.id)} onEndReached={more} loadingMore={loadingMore} tapsKeepKeyboard />
          </View>
        )
      ) : (
        <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <>
            <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Categories</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {cats.map((k) => (
                <Pressable key={k.name} accessibilityRole="button" accessibilityLabel={k.name} onPress={() => { tap(); setQ(k.name); }}
                  style={({ pressed }) => ({ width: '48.5%', height: 84, borderRadius: 16, overflow: 'hidden', backgroundColor: c.soft, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  {k.art && <ArtImage art={k.art} fill small />}
                  <View style={{ position: 'absolute', left: 10, bottom: 8, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text weight={800} size={12} color="overInk">{k.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        </ScrollView>
      )}
    </Screen>
  );
}
