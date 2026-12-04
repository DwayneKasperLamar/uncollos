import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/ui';
import { listArtworks } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { Artwork } from '@/lib/types';

export default function Saved() {
  const router = useRouter();
  const { saved, toggleSaved } = useStore();
  const [all, setAll] = useState<Artwork[]>([]);
  useEffect(() => { listArtworks().then(setAll).catch(() => {}); }, []);
  const items = saved.map((id) => all.find((a) => a.id === id)).filter((a): a is Artwork => !!a);

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
        <Text weight={800} size={24} accessibilityRole="header">Saved</Text>
        {saved.length > 0 && <Text color="muted" size={12}>{saved.length} saved</Text>}
      </View>
      {saved.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 8, paddingHorizontal: 40 }}>
          <Icon name="heart" size={40} color="muted" />
          <Text weight={800} size={16}>Nothing saved yet</Text>
          <Text color="muted" size={12} weight={500} align="center">Tap the heart on any artwork and it will wait for you here.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <Masonry items={items} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
        </ScrollView>
      )}
    </Screen>
  );
}
