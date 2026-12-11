// The pieces the Home feed and the shop screens are built from. Art is always shown whole, never trimmed.
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type DimensionValue, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AiTag, ArtPicture } from './Shaped';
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

/** A label written on a picture, in a dark glass bubble that reads on any art. */
function OnPicture({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[{ position: 'absolute', backgroundColor: c.scrim }, style]}>{children}</View>;
}

/** A picture shown whole on a soft blurred copy of itself, so the card is full and the art is never cut. */
export function OnBlur({ uri, inset, children, style }: { uri?: string | null; inset: { top: number; bottom: number; side: number } | null; children?: ReactNode; style: object }) {
  const { c } = useTheme();
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: c.soft }, style]}>
      {uri ? <Image source={{ uri }} blurRadius={24} contentFit="cover" cachePolicy="memory-disk" recyclingKey={`blur-${uri}`} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.9 }} /> : null}
      {uri && inset ? <Image source={{ uri }} contentFit="contain" transition={220} cachePolicy="memory-disk" recyclingKey={uri} style={{ position: 'absolute', top: inset.top, bottom: inset.bottom, left: inset.side, right: inset.side }} /> : null}
      {children}
    </View>
  );
}

/** A tall album card for a sideways row: the cover on its blurred copy, the title in a dark label on the picture. */
export function AlbumPoster({ album, width = 178, height = 250, onPress }: { album: Album; width?: number; height?: number; onPress: () => void }) {
  return (
    <Press label={`${album.isNew ? 'New album: ' : 'Album: '}${album.name}`} width={width} onPress={onPress}>
      <OnBlur uri={album.covers[0]} inset={{ top: 44, bottom: 84, side: 26 }} style={{ height, borderRadius: 22 }}>
        {album.isNew ? (
          <OnPicture style={{ left: 10, top: 10, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text weight={800} size={10} color="scrimInk">New album</Text>
          </OnPicture>
        ) : null}
        <OnPicture style={{ left: 8, right: 8, bottom: 8, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 8 }}>
          <Text weight={900} size={13} color="scrimInk" lines={2} style={{ textTransform: 'uppercase' }}>{album.name}</Text>
        </OnPicture>
      </OnBlur>
    </Press>
  );
}

/** The featured albums, one large card per swipe: title in the middle, the album's pictures along the bottom, dots below. */
export function AlbumHero({ albums, onOpen }: { albums: Album[]; onOpen: (name: string) => void }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {albums.map((a) => {
          return (
            <View key={a.name} style={{ width, paddingHorizontal: 16 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${a.isNew ? 'New album: ' : 'Album: '}${a.name}`} onPress={() => { tap(); onOpen(a.name); }} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
                <OnBlur uri={a.covers[0]} inset={null} style={{ height: 230, borderRadius: 26 }}>
                  {/* the cover is only a soft blurred backdrop here: the real pieces are the small pictures below */}
                  <View style={{ position: 'absolute', top: 22, left: 16, right: 16, alignItems: 'center' }}>
                    <View style={{ backgroundColor: c.scrim, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', maxWidth: '100%' }}>
                      <Text weight={900} size={21} color="scrimInk" align="center" lines={2} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{a.isNew ? `New album: ${a.name}` : a.name}</Text>
                    </View>
                  </View>
                  <View style={{ position: 'absolute', left: 0, right: 0, bottom: 14, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                    {a.covers.slice(0, 4).map((uri) => (
                      <View key={uri} style={{ width: 50, height: 68, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: c.scrimInk, backgroundColor: c.scrim }}>
                        <Image source={{ uri }} contentFit="contain" cachePolicy="memory-disk" recyclingKey={`t-${uri}`} style={{ flex: 1 }} />
                      </View>
                    ))}
                  </View>
                </OnBlur>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
      {albums.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {albums.map((a, i) => <View key={a.name} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === slide ? c.accent : c.line }} />)}
        </View>
      )}
    </View>
  );
}

/** The picture a piece is shown with: its first picture, or the framed render. */
const coverOf = (a: Artwork) => a.imageUrl;

/** A tall card for a sideways row: the art whole on a blurred copy of itself, its title and price in a glass label. */
export function ArtPoster({ art, width = 168, height = 240, onPress }: { art: Artwork; width?: number; height?: number; onPress: () => void }) {
  const price = `from ${money(art.fromPrice)}`;
  return (
    <Press label={`${art.title}, ${price}`} width={width} onPress={onPress}>
      <OnBlur uri={coverOf(art)} inset={{ top: 16, bottom: 74, side: 18 }} style={{ height, borderRadius: 24 }}>
        {art.aiMade ? <View style={{ position: 'absolute', top: 10, left: 10 }}><AiTag inline /></View> : null}
        <OnPicture style={{ left: 8, right: 8, bottom: 8, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 8 }}>
          <Text weight={900} size={13} color="scrimInk" lines={1}>{art.title}</Text>
          <Text weight={700} size={10} color="scrimInk" style={{ opacity: 0.8 }}>{price}</Text>
        </OnPicture>
      </OnBlur>
    </Press>
  );
}

/** The featured pieces, one large card per swipe, dots below. */
export function ArtHero({ arts, onOpen }: { arts: Artwork[]; onOpen: (id: string) => void }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  if (arts.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {arts.map((a) => (
          <View key={a.id} style={{ width, paddingHorizontal: 16 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${a.title}, from ${money(a.fromPrice)}`} onPress={() => { tap(); onOpen(a.id); }} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <OnBlur uri={coverOf(a)} inset={{ top: 16, bottom: 74, side: 40 }} style={{ height: 330, borderRadius: 28 }}>
                <OnPicture style={{ left: 10, right: 10, bottom: 10, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 }}>
                  <Text weight={900} size={17} color="scrimInk" lines={1}>{a.title}</Text>
                  <Text weight={700} size={11} color="scrimInk" style={{ opacity: 0.85 }}>{`from ${money(a.fromPrice)}`}</Text>
                </OnPicture>
              </OnBlur>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      {arts.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {arts.map((a, i) => <View key={a.id} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === slide ? c.accent : c.line }} />)}
        </View>
      )}
    </View>
  );
}

/** A piece in a row or a column. With no `width`, the card is as wide as the picture needs at this `height`.
 * `plain` shows the art with no frame, with the price of buying it that way. */
export function ArtCard({ art, width, height = 190, plain, onPress }: { art: Artwork; width?: number; height?: number; plain?: boolean; onPress: () => void }) {
  const [measured, setMeasured] = useState(Math.round(height * 0.8));
  const price = plain && art.plainFromPrice != null ? `from ${money(art.plainFromPrice)}` : `from ${money(art.fromPrice)}${plain ? ' framed' : ''}`;
  return (
    <Press label={`${art.title}, ${price}`} width={width ?? measured} onPress={onPress}>
      <View>
        <ArtPicture art={art} plain={plain} height={width ? undefined : height} onWidth={width ? undefined : setMeasured} />
      </View>
      <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{art.title}</Text>
      <Text weight={500} size={11} color="muted" lines={1}>{price}</Text>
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
