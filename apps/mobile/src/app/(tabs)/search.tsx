import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArtImage } from '@/components/ArtImage';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { Field, Text, tap } from '@/components/ui';
import { listArtworks, listCategories, searchArtworks } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Artwork } from '@/lib/types';

export default function Search() {
  const router = useRouter();
  const { c } = useTheme();
  const { saved, toggleSaved } = useStore();
  const [q, setQ] = useState('');
  const [cats, setCats] = useState<{ name: string; art?: Artwork }[]>([]);
  const [found, setFound] = useState<Artwork[]>([]);
  const results = q.trim() ? found : null;

  useEffect(() => {
    Promise.all([listCategories(), listArtworks()]).then(([names, arts]) => setCats(names.map((name) => ({ name, art: arts.find((a) => a.category === name) })))).catch(() => {});
  }, []);
  useEffect(() => {
    if (!q.trim()) return;
    const t = setTimeout(() => { searchArtworks(q).then(setFound).catch(() => setFound([])); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const open = (a: Artwork) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } });

  return (
    <Screen bottom={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        <Text weight={800} size={24} accessibilityRole="header">Search</Text>
        <View>
          <Field placeholder="Search art, categories, tags" value={q} onChangeText={setQ} returnKeyType="search" autoCapitalize="none" style={{ paddingLeft: 42 } as never} />
          <View style={{ position: 'absolute', left: 14, top: 16 }} pointerEvents="none"><Icon name="search" size={18} color="muted" /></View>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {results ? (
          results.length === 0 ? (
            <Text color="muted" size={13} weight={500} align="center" style={{ marginTop: 40 }}>Nothing matches &ldquo;{q}&rdquo;. Try another word.</Text>
          ) : (
            <Masonry items={results} saved={saved} onOpen={open} onToggleSave={(a) => toggleSaved(a.id)} />
          )
        ) : (
          <>
            <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Categories</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {cats.map((k) => (
                <Pressable key={k.name} accessibilityRole="button" accessibilityLabel={k.name} onPress={() => { tap(); setQ(k.name); }}
                  style={({ pressed }) => ({ width: '48.5%', height: 84, borderRadius: 16, overflow: 'hidden', backgroundColor: c.soft, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  {k.art && <ArtImage art={k.art} fill />}
                  <View style={{ position: 'absolute', left: 10, bottom: 8, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text weight={800} size={12} color="overInk">{k.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
