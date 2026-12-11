import { useCallback, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Screen } from '@/components/Screen';
import { BagButton, FurnitureCard } from '@/components/Shop';
import { Button, Text, money, tap } from '@/components/ui';
import { listFurniture } from '@/lib/api';
import { getStoreProducts } from '@/lib/http';
import { lastPosition } from '@/lib/location';
import { navScroll } from '@/lib/nav';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Furniture, StoreProduct } from '@/lib/types';

export default function FurnitureList() {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [pieces, setPieces] = useState<Furniture[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [fromStores, setFromStores] = useState<StoreProduct[]>([]);  // goods that partner stores list at their own prices
  const { address } = useStore();
  const load = useCallback(() => {
    setFailed(false);
    listFurniture().then(setPieces).catch(() => setFailed(true));
    getStoreProducts(address?.state ?? '', address?.city ?? '', lastPosition()).then(setFromStores).catch(() => {});
  }, [address?.state, address?.city]);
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
          {fromStores.length > 0 ? (
            <View style={{ width: '100%', gap: 10, paddingTop: 14 }}>
              <Text weight={800} size={16}>From partner stores</Text>
              <Text color="muted" size={12} weight={500}>You pay the store, not the app. Go there or call first.</Text>
              {fromStores.map((p) => (
                <View key={p.id} style={{ backgroundColor: c.card, borderRadius: radius.card, padding: 12, gap: 6 }}>
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    {p.photoUrl ? <Image source={{ uri: p.photoUrl }} style={{ width: 64, height: 64, borderRadius: 12 }} accessibilityLabel={p.name} /> : null}
                    <View style={{ flex: 1 }}>
                      <Text weight={800} size={14} lines={2}>{p.name}</Text>
                      <Text weight={900} size={13}>{money(p.price)}</Text>
                    </View>
                  </View>
                  {p.description ? <Text color="muted" size={12} weight={500} lines={3}>{p.description}</Text> : null}
                  <Text size={12} weight={700}>{`${p.storeName ?? 'Store'} · ${p.city ?? ''}${p.distanceKm != null ? ` · ${p.distanceKm < 1 ? 'under 1' : Math.round(p.distanceKm)} km` : ''}`}</Text>
                  <View style={{ flexDirection: 'row', gap: 16 }}>
                    <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.storeName ?? ''} ${p.street ?? ''}, ${p.city ?? ''}, ${p.state ?? ''}`)}`).catch(() => {}); }}>
                      <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Directions</Text>
                    </Pressable>
                    {p.phone ? (
                      <Pressable accessibilityRole="link" hitSlop={8} onPress={() => { tap(); Linking.openURL(`tel:${p.phone!.replace(/[^0-9+]/g, '')}`).catch(() => {}); }}>
                        <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Call</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
