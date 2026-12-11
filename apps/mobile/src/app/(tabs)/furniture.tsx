import { useCallback, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Screen } from '@/components/Screen';
import { BagButton, FurnitureCard } from '@/components/Shop';
import { Button, Text } from '@/components/ui';
import { listFurniture } from '@/lib/api';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Furniture } from '@/lib/types';

export default function FurnitureList() {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [pieces, setPieces] = useState<Furniture[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    listFurniture().then(setPieces).catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);
  const half = (width - 16 * 2 - 10) / 2;

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
        <Text weight={800} size={24} accessibilityRole="header">Furniture</Text>
        <BagButton />
      </View>
      {failed && !pieces ? (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 80 }}>
          <Text weight={800} size={16}>You are offline</Text>
          <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : (
        <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 16, paddingTop: 4, paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
          {pieces === null ? [0, 1, 2, 3].map((i) => <View key={i} style={{ width: half, height: 160, borderRadius: radius.card, backgroundColor: c.soft }} />)
            : pieces.length === 0 ? <Text color="muted" size={13} weight={600}>No furniture yet.</Text>
              : pieces.map((p) => <FurnitureCard key={p.id} piece={p} width={half} onPress={() => router.push({ pathname: '/furniture/[id]', params: { id: p.id } } as unknown as Href)} />)}
        </ScrollView>
      )}
    </Screen>
  );
}
