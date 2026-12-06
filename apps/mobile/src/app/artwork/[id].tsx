import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtImage } from '@/components/ArtImage';
import { FramedArt } from '@/components/FramedArt';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Button, Chip, Note, Text, money, tap } from '@/components/ui';
import { getArtwork, listSimilar, quote } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { real } from '@/lib/text';
import { deliveryLine, loadFrames, loadShipping } from '@/lib/frames';
import type { Artwork, Frames, Quote, Recipe, ShippingArea } from '@/lib/types';

const HERO_H = 400;
type Tile = { id: string; label: string; ratio: [number, number]; imageUrl?: string; thumbUrl?: string; art?: Artwork['art'] };

export default function ArtworkPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { saved, toggleSaved, addToCart } = useStore();
  const [data, setData] = useState<{ id: string; art: Artwork | null; similar: Artwork[]; frames: Frames | null; delivery: ShippingArea[]; failed: boolean } | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [q, setQ] = useState<Quote | null>(null);
  const [added, setAdded] = useState(false);
  const [slide, setSlide] = useState(0);  // which picture of the piece is showing at the top
  const pager = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    let live = true;
    // The frame colours and styles are the server's to offer: the first colour is the default. Delivery lines are a bonus.
    Promise.all([getArtwork(id), listSimilar(id), loadFrames(), loadShipping().catch(() => [] as ShippingArea[])])
      .then(([a, s, f, d]) => {
        if (!live) return;
        setData({ id, art: a, similar: s, frames: f, delivery: d, failed: false });
        if (a) setRecipe({ artworkId: a.id, sizeIndex: Math.max(0, Math.min(1, a.sizes.length - 1)), colour: f.colours[0]?.key ?? '', style: f.styles.find((x) => x.key === 'classic')?.key ?? f.styles[0]?.key ?? '' });
      })
      .catch(() => { if (live) setData({ id, art: null, similar: [], frames: null, delivery: [], failed: true }); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (!recipe || !data?.art || data.art.id !== recipe.artworkId) return;
    let live = true;
    quote(recipe).then((x) => { if (live) setQ(x); }).catch(() => {});
    return () => { live = false; };
  }, [recipe, data]);

  const loaded = data && data.id === id ? data : null;
  const art = loaded ? loaded.art : undefined;
  const similar = loaded?.similar ?? [];
  const failed = !!loaded?.failed;
  const frames = loaded?.frames ?? { colours: [], styles: [] };
  const delivery = loaded?.delivery ?? [];
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const set = (patch: Partial<Recipe>) => { tap(); setAdded(false); setRecipe((r) => (r ? { ...r, ...patch } : r)); };

  if (art === undefined) {
    // Space first, no spinner and no words: the shape of the page is there at once and the picture fades in when it arrives.
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ height: HERO_H, backgroundColor: c.hero }} />
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 12 }}>
          <View style={{ height: 24, width: '62%', borderRadius: 8, backgroundColor: c.soft }} />
          <View style={{ height: 12, width: '38%', borderRadius: 6, backgroundColor: c.soft }} />
          <View style={{ height: 70, borderRadius: 14, backgroundColor: c.soft, marginTop: 10 }} />
        </View>
      </View>
    );
  }
  if (art === null || !recipe || recipe.artworkId !== art.id) {
    if (art && (!recipe || recipe.artworkId !== art.id)) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32, paddingTop: insets.top }}>
        <Text weight={800} size={16}>{failed ? 'Could not load this piece' : 'This piece is no longer here'}</Text>
        <Button label="Back to the store" variant="soft" height={42} onPress={goBack} style={{ paddingHorizontal: 28 }} />
      </View>
    );
  }

  const isSaved = saved.includes(art.id);
  const landscape = art.ratio[0] > art.ratio[1];
  const frameWidth = landscape ? 250 : art.ratio[0] === art.ratio[1] ? 215 : 190;
  // A picture that already has its frame (or a room) in it fills the top area: edge to edge, as tall as its own shape needs (never more
  // than 62% of the screen), whole, never trimmed. Pictures to be framed by us keep the fixed-height area.
  const ratio = art.ratio[0] / art.ratio[1];
  // A framed picture starts at the very top of the screen (behind the clock and the buttons) and runs edge to edge: the screen is the picture.
  const heroH = art.framed ? Math.round(Math.min(screenW / ratio, screenH * 0.74)) : HERO_H;
  const topPad = art.framed ? 0 : insets.top;
  const fitH = heroH - topPad - (art.framed ? 0 : 44);
  const fitW = Math.min(screenW, fitH * ratio);
  // The picture has its own light background, so the icons on it are dark whatever the app's theme is.
  const onArt: 'artInk' | 'ink' = art.framed ? 'artInk' : 'ink';
  const size = art.sizes[recipe.sizeIndex];
  const framed = !!art.framed;
  const pictures = art.pictures ?? [];  // the frame is already in the picture: the app shows it as it is and never adds one

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {framed ? <StatusBar style="dark" /> : null}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 }}>
        <View style={{ height: heroH, backgroundColor: c.hero }}>
          {/* The flat picture is the first and main slide; the live 3D view (app/view3d) opens from the "3D view" chip. */}
          <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / screenW))}>
            <View style={{ width: screenW, height: heroH, alignItems: 'center', justifyContent: 'center', paddingTop: topPad }}>
              <Animated.View key={`${framed ? 'framed' : `${recipe.colour}-${recipe.style}`}-${art.id}`} entering={FadeIn.duration(300)}>
                {framed
                  ? <View style={{ width: fitW, overflow: 'hidden' }}><ArtImage art={art} /></View>
                  : <FramedArt art={art} colour={recipe.colour} style={recipe.style} width={frameWidth} />}
              </Animated.View>
            </View>
            {pictures.map((p) => (
              <View key={p.id} style={{ width: screenW, height: heroH, alignItems: 'center', justifyContent: 'center', paddingTop: topPad }}>
                <View style={{ width: Math.min(screenW, fitH * (p.ratio[0] / p.ratio[1])), overflow: 'hidden' }}><ArtImage art={{ imageUrl: p.imageUrl, thumbUrl: p.thumbUrl, ratio: p.ratio, title: `${art.title}, ${p.label}` }} /></View>
              </View>
            ))}
          </ScrollView>
          {slide === 0 && art.imageUrl && (
            <Pressable accessibilityRole="button" accessibilityLabel="Open the 3D view" hitSlop={10}
              onPress={() => { tap(); router.push({ pathname: '/view3d/[id]', params: { id: art.id, colour: recipe.colour, style: recipe.style, longIn: String(Math.max(size[0], size[1])), shortIn: String(Math.min(size[0], size[1])) } } as unknown as Href); }}
              style={{ position: 'absolute', bottom: 34, alignSelf: 'center', backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Text size={12} weight={800} color="overInk">3D view</Text>
            </Pressable>
          )}
          {pictures.length > 0 && (
            <>
              <View pointerEvents="none" style={{ position: 'absolute', bottom: 34, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
                {[null, ...pictures].map((_, i) => <View key={i} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === slide ? c[onArt] : c.line }} />)}
              </View>
              <View pointerEvents="none" style={{ position: 'absolute', bottom: 30, right: 14, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                <Text size={10} weight={800} color="overInk">{slide + 1} / {pictures.length + 1}</Text>
              </View>
            </>
          )}
        </View>
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 18 }}>
          {pictures.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[{ id: 'main', label: 'Front', ratio: art.ratio, imageUrl: art.imageUrl, thumbUrl: art.thumbUrl, art: art.art }, ...pictures].map((p: Tile, i) => (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Show ${p.label}`} accessibilityState={{ selected: slide === i }} onPress={() => { tap(); setSlide(i); pager.current?.scrollTo({ x: i * screenW, animated: true }); }} style={{ width: 62, alignItems: 'center', gap: 3 }}>
                  <View style={{ width: 62, height: 46, borderRadius: 9, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: slide === i ? c.ink : 'transparent', overflow: 'hidden' }}>
                    <View style={{ height: 38, aspectRatio: p.ratio[0] / p.ratio[1], maxWidth: 58 }}><ArtImage art={{ art: p.art, imageUrl: p.imageUrl, thumbUrl: p.thumbUrl, ratio: p.ratio, title: p.label }} small fill /></View>
                  </View>
                  <Text size={10} weight={slide === i ? 800 : 600} color={slide === i ? 'ink' : 'muted'}>{p.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <View style={{ gap: 3 }}>
            <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{art.title}</Text>
            <Text color="muted" size={12}>{real(art.creatorName) ? `by ${art.creatorName} · ` : ''}{art.category}</Text>
          </View>

          <View style={{ flexDirection: 'row' }}>
            {[
              [`${size[0]} × ${size[1]}`, 'Size, inches'],
              [framed ? 'Included' : `${recipe.style[0].toUpperCase()}${recipe.style.slice(1)}`, 'Frame'],
              [q?.readyInDays ? `${q.readyInDays} days` : 'To order', 'Made for you'],
            ].map(([v, l], i) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
                <Text weight={800} size={13}>{v}</Text>
                <Text color="muted" size={10}>{l}</Text>
              </View>
            ))}
          </View>

          <Group title="Size">
            {art.sizes.map((s, i) => <Chip key={i} label={`${s[0]} × ${s[1]} in`} on={recipe.sizeIndex === i} onPress={() => set({ sizeIndex: i })} />)}
          </Group>
          {framed ? (
            <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>This picture already has its own frame, so it comes exactly as you see it. Nothing is added.</Text>
          ) : (
            <>
          <Group title="Frame" gap={12}>
            {frames.colours.map((k) => (
              <Pressable key={k.key} accessibilityRole="button" accessibilityLabel={k.label} accessibilityState={{ selected: recipe.colour === k.key }} onPress={() => set({ colour: k.key })} style={{ alignItems: 'center', gap: 5 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: k.hex, borderWidth: 1, borderColor: c.line }}>
                  {recipe.colour === k.key && <View style={{ position: 'absolute', inset: -5, borderRadius: 25, borderWidth: 2, borderColor: c.ink }} />}
                </View>
                <Text size={10} color="muted" weight={600}>{k.label}</Text>
              </Pressable>
            ))}
          </Group>
          <Group title="Frame style">
            {frames.styles.map((s) => <Chip key={s.key} label={s.label} on={recipe.style === s.key} onPress={() => set({ style: s.key })} />)}
          </Group>
            </>
          )}

          <View style={{ gap: 6 }}>
            <Text weight={800} size={15}>About this piece</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {[...art.tags, art.category].map((t) => (
                <View key={t} style={{ backgroundColor: c.soft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}><Text size={11} weight={600}>{t}</Text></View>
              ))}
            </View>
          </View>

          <View>
            <Text weight={800} size={15} style={{ marginBottom: 2 }}>Details</Text>
            {q && (
              <>
                <Kv k="Size" v={`${size[0]} × ${size[1]} in`} />
                <Kv k="Frame" v={framed ? 'Already in the picture' : `${frames.styles.find((x) => x.key === recipe.style)?.label ?? recipe.style}, ${(frames.colours.find((x) => x.key === recipe.colour)?.label ?? recipe.colour).toLowerCase()}`} />
                {q.lines.map((l) => <Kv key={l.label} k={l.label} v={money(l.amount)} />)}
                <Kv k="Total" v={money(q.total)} bold />
              </>
            )}
          </View>
          {delivery.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text weight={800} size={15}>Delivery by Silkroad</Text>
              {delivery.map((a) => <Text key={a.id} color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>{deliveryLine(a, money)}</Text>)}
              <Text color="muted" size={11} weight={500}>Added to your total at checkout. Following your rider on a map is Soon.</Text>
            </View>
          )}
          <Note>Every piece is made to order. The price shown is for the size{framed ? '' : ' and frame'} you chose, and it is checked again when you pay.</Note>

          <View style={{ gap: 12 }}>
            <Text weight={800} size={16}>More like this</Text>
            <Masonry items={similar} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
          </View>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', top: insets.top + 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => { tap(); goBack(); }} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={28} color={onArt} /></Pressable>
        <View style={{ width: 44, height: 44 }} />
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: isSaved }} onPress={() => { tap(); toggleSaved(art.id); }} hitSlop={8}
          style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bookmark" size={30} fill={isSaved} />
        </Pressable>
        <Button
          label={added ? 'Added to cart' : 'Add to cart'}
          right={added ? undefined : q ? money(q.total) : '…'}
          disabled={!q}
          height={52}
          style={{ flex: 1, ...(added ? { backgroundColor: c.good } : {}) }}
          onPress={() => { addToCart(recipe); setAdded(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }}
        />
      </View>
    </View>
  );
}

function Group({ title, children, gap = 6 }: { title: string; children: React.ReactNode; gap?: number }) {
  return (
    <View style={{ gap: 8 }}>
      <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{children}</View>
    </View>
  );
}
function Kv({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700} align="right" style={{ flexShrink: 1 }}>{v}</Text>
    </View>
  );
}
