import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/ui';
import { getArtwork } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { Artwork } from '@/lib/types';

export default function Saved() {
  const router = useRouter();
  const { saved, toggleSaved } = useStore();
  // Only the saved pictures are asked for, one by one (the shelves are paged, so "everything" is not at hand). Each is asked once.
  const [byId, setById] = useState<Record<string, Artwork>>({});
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const missing = saved.filter((id) => !asked.current.has(id));
    missing.forEach((id) => asked.current.add(id));
    if (!missing.length) return;
    void Promise.all(missing.map((id) => getArtwork(id).catch(() => { asked.current.delete(id); return null; })))
      .then((found) => setById((old) => ({ ...old, ...Object.fromEntries(found.filter((a): a is Artwork => !!a).map((a) => [a.id, a])) })));
  }, [saved]);
  const items = saved.map((id) => byId[id]).filter((a): a is Artwork => !!a);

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
          <Text color="muted" size={12} weight={500} align="center">Tap the bookmark on any artwork and it will wait for you here.</Text>
        </View>
      ) : (
        <Masonry items={items} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
      )}
    </Screen>
  );
}
