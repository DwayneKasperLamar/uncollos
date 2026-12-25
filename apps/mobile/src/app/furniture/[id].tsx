import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { BagButton } from '@/components/Shop';
import { Button, Note, RoundButton, Text, money, tap } from '@/components/ui';
import { getFurniture } from '@/lib/api';
import { deliveryLine, useShipping } from '@/lib/frames';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Furniture } from '@/lib/types';

/** One piece of furniture: its pictures, size in inches, colours, and Start a chat. Every piece is made once ordered, and the order
 *  (wood, colour, size, price, time) is agreed in a chat with the team, so there is no Add to cart. */
export default function FurniturePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { saved, toggleSaved } = useStore();
  const delivery = useShipping();
  const [data, setData] = useState<{ id: string; piece: Furniture | null; failed: boolean } | null>(null);
  const [colour, setColour] = useState('');
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    let live = true;
    getFurniture(id)
      .then((piece) => { if (live) { setData({ id, piece, failed: false }); setColour(piece?.colours[0]?.name ?? ''); } })
      .catch(() => { if (live) setData({ id, piece: null, failed: true }); });
    return () => { live = false; };
  }, [id]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const loaded = data && data.id === id ? data : null;
  if (!loaded) return <View style={{ flex: 1, backgroundColor: c.bg }}><View style={{ height: 360, backgroundColor: c.hero }} /></View>;
  const piece = loaded.piece;
  if (!piece) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 }}>
        <Text weight={800} size={16}>{loaded.failed ? 'Could not load this piece' : 'This piece is no longer here'}</Text>
        <Button label="Back" variant="soft" height={42} onPress={goBack} style={{ paddingHorizontal: 28 }} />
      </View>
    );
  }

  const key = `f:${piece.id}`;
  const isSaved = saved.includes(key);
  const price = piece.price > 0 ? money(piece.price) : 'Asking price';
  const startChat = () => {
    tap();
    const ask = piece.colours.length && colour ? `Hello, I would like the ${piece.name} in ${colour}.` : `Hello, I would like the ${piece.name}.`;
    router.push(`/chat/new?kind=furniture&subject=${encodeURIComponent(piece.id)}&title=${encodeURIComponent(piece.name)}&ask=${encodeURIComponent(ask)}` as Href);
  };
  const heroH = Math.round(Math.min(width, 420));
  const [w, d, h] = piece.sizeIn;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 }}>
        <View style={{ backgroundColor: c.hero, paddingTop: insets.top + 56 }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {piece.pictures.map((p, i) => (
              <Image key={p.imageUrl} source={{ uri: p.imageUrl }} placeholder={p.thumbUrl ? { uri: p.thumbUrl } : undefined} placeholderContentFit="contain" contentFit="contain" transition={220} accessibilityLabel={`${piece.name}, picture ${i + 1}`} style={{ width, height: heroH }} />
            ))}
          </ScrollView>
          <View style={{ height: 34, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5 }}>
            {piece.pictures.length > 1 && piece.pictures.map((p, i) => <View key={p.imageUrl} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === slide ? c.ink : c.line }} />)}
          </View>
        </View>

        <View style={{ padding: 18, gap: 18 }}>
          <View style={{ gap: 3 }}>
            <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{piece.name}</Text>
            <Text color="muted" size={12}>{piece.category}</Text>
            <Text weight={900} size={18} style={{ marginTop: 6 }}>{price}</Text>
            {piece.price <= 0 ? <Text color="muted" size={11}>The price depends on the wood and finish you pick. Ask us in the chat.</Text> : null}
          </View>
          <View style={{ flexDirection: 'row' }}>
            {[[`${w} × ${d} × ${h}`, 'W × D × H, inches'], [piece.makeTime || 'Depends on the piece', 'Time to make']].map(([v, l], i) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
                <Text weight={800} size={13}>{v}</Text>
                <Text color="muted" size={10}>{l}</Text>
              </View>
            ))}
          </View>

          <Note>
            Every piece of furniture is made once you order it. None is made ahead and kept. How long it takes depends on the kind of furniture{piece.makeTime ? `: this one takes about ${piece.makeTime}` : ''}. To order, start a chat with us: we agree the wood, the colour, the size and the price there.
          </Note>

          {piece.colours.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Colour</Text>
              <Text color="muted" size={11}>Wood colours look different on every screen. Ask in the chat and we will show you real samples.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {piece.colours.map((k) => (
                  <Pressable key={k.name} accessibilityRole="button" accessibilityLabel={k.name} accessibilityState={{ selected: colour === k.name }} onPress={() => { tap(); setColour(k.name); }} style={{ alignItems: 'center', gap: 5 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: k.hex, borderWidth: 1, borderColor: c.line }}>
                      {colour === k.name && <View style={{ position: 'absolute', inset: -5, borderRadius: 25, borderWidth: 2, borderColor: c.ink }} />}
                    </View>
                    <Text size={10} color="muted" weight={600}>{k.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {piece.about ? (
            <View style={{ gap: 6 }}>
              <Text weight={800} size={15}>About this piece</Text>
              <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>{piece.about}</Text>
            </View>
          ) : null}
          {delivery.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text weight={800} size={15}>Delivery by Goyar</Text>
              {delivery.map((a) => <Text key={a.id} color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>{deliveryLine(a, money)}</Text>)}
              <Text color="muted" size={11} weight={500}>Agreed with you in the chat.</Text>
            </View>
          )}
          <Note>Seeing furniture in 3D is Soon.</Note>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <RoundButton label="Back" onPress={goBack} size={40}><Icon name="back" size={20} /></RoundButton>
        <BagButton />
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: isSaved }} onPress={() => { tap(); toggleSaved(key); }} hitSlop={8} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bookmark" size={30} fill={isSaved} />
        </Pressable>
        <Button
          label="Start a chat to order"
          icon={<Icon name="chat" size={18} />}
          right={price}
          height={52}
          style={{ flex: 1 }}
          onPress={startChat}
        />
      </View>
    </View>
  );
}
