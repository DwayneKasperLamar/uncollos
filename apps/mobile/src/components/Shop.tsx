// The pieces the Home feed and the shop screens are built from. Art is always shown whole, never trimmed.
import { type ReactNode } from 'react';
import { Pressable, View, type DimensionValue } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ArtImage } from './ArtImage';
import { Icon } from './icons';
import { GlassFill, Text, money, tap } from './ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Album, Artwork, Furniture } from '@/lib/types';

export function BagButton() {
  const router = useRouter();
  const { c } = useTheme();
  const { cart } = useStore();
  const count = cart.reduce((a, l) => a + l.qty, 0);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open cart, ${count} items`} onPress={() => { tap(); router.push('/cart'); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
      <GlassFill round={20} />
      <View pointerEvents="none"><Icon name="bag" size={19} /></View>
      {count > 0 && (
        <View style={{ position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text weight={800} size={10} color="onPrimary">{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function SectionHead({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
      <Text weight={800} size={16} accessibilityRole="header">{title}</Text>
      {onSeeAll ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`See all ${title}`} hitSlop={12} onPress={() => { tap(); onSeeAll(); }}>
          <Text weight={700} size={12} color="muted">See all</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Press({ label, onPress, width, children }: { label: string; onPress: () => void; width: DimensionValue; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {children}
    </Pressable>
  );
}

/** A picture shown whole inside a box of any shape. */
export function Whole({ uri, height, label }: { uri?: string | null; height: number; label?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ height, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
      {uri ? <Image source={{ uri }} contentFit="contain" transition={220} cachePolicy="memory-disk" recyclingKey={uri} accessibilityLabel={label} style={{ flex: 1 }} /> : null}
    </View>
  );
}

export function AlbumCard({ album, width = 140, onPress }: { album: Album; width?: DimensionValue; onPress: () => void }) {
  const count = `${album.count} ${album.count === 1 ? 'piece' : 'pieces'}`;
  return (
    <Press label={`${album.name}, ${count}`} width={width} onPress={onPress}>
      <Whole uri={album.covers[0]} height={170} />
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{album.name}</Text>
      <Text weight={500} size={11} color="muted">{album.isNew ? `New · ${count}` : count}</Text>
    </Press>
  );
}

export function ArtCard({ art, width = 140, onPress }: { art: Artwork; width?: DimensionValue; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Press label={`${art.title}, from ${money(art.fromPrice)}`} width={width} onPress={onPress}>
      <View style={{ height: 170, borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
        <ArtImage art={art} small fill />
      </View>
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{art.title}</Text>
      <Text weight={500} size={11} color="muted">from {money(art.fromPrice)}</Text>
    </Press>
  );
}

export function FurnitureCard({ piece, width = 160, onPress }: { piece: Furniture; width?: DimensionValue; onPress: () => void }) {
  const first = piece.pictures[0];
  return (
    <Press label={`${piece.name}, ${money(piece.price)}`} width={width} onPress={onPress}>
      <Whole uri={first?.thumbUrl ?? first?.imageUrl} height={130} />
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{piece.name}</Text>
      <Text weight={500} size={11} color="muted">{money(piece.price)}{!piece.madeToOrder && piece.stock === 0 ? ' · Sold out' : ''}</Text>
    </Press>
  );
}
