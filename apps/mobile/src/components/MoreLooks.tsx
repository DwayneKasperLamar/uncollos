// The six Home looks added by the drawing of 2026-12-26: Gallery wall, Ribbon, Magazine, Night, Festive and Bento.
// Like the first four (HomeLooks.tsx), each shows only what the server sent in the feed, and leads to the same places.
import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import Animated, { Easing, FadeIn, FadeInDown, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { useGo } from './HomeBlocks';
import { Icon } from './icons';
import { Text, furniturePrice, tap } from './ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import type { Album, Artwork, Feed, HomeLook } from '@/lib/types';

const picture = (a: Artwork) => (a.framed && a.trimmedUrl ? a.trimmedUrl : a.thumbUrl ?? a.imageUrl) ?? '';

function Head({ title, line, onAll, ink = 'ink' }: { title: string; line?: string; onAll?: () => void; ink?: ColorName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 16 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text weight={900} size={22} color={ink} accessibilityRole="header" style={{ letterSpacing: -0.5 }}>{title}</Text>
        {line ? <Text weight={600} size={12} color="muted">{line}</Text> : null}
      </View>
      {onAll ? (
        <Pressable accessibilityRole="button" accessibilityLabel="See all the art" onPress={() => { tap(); onAll(); }} hitSlop={8}>
          <Text weight={700} size={13} color="muted">See all</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------- Gallery wall: a painted wall with pieces hung salon-style ----------------
const SPOTS = [
  { x: 0.06, y: 0.06, w: 0.4, h: 0.37 }, { x: 0.53, y: 0.04, w: 0.38, h: 0.27 }, { x: 0.57, y: 0.37, w: 0.34, h: 0.31 },
  { x: 0.05, y: 0.5, w: 0.45, h: 0.42 }, { x: 0.56, y: 0.74, w: 0.3, h: 0.2 },
];

export function GalleryWallLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { width } = useWindowDimensions();
  const W = width - 32, H = Math.round(W * 1.08);
  const pieces = feed.art.slice(0, SPOTS.length);
  if (!pieces.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <Head title="On the wall" line="Tap a piece to open it" onAll={to.allArt} />
      <View style={{ marginHorizontal: 16, height: H, borderRadius: 28, backgroundColor: c.wallGreen, overflow: 'hidden' }}>
        {pieces.map((a, i) => {
          const s = SPOTS[i];
          return (
            <Animated.View key={a.id} entering={FadeInDown.delay(i * 120).duration(600)} style={{ position: 'absolute', left: s.x * W, top: s.y * H, width: s.w * W, height: s.h * H }}>
              {/* the picture light above each piece */}
              <View style={{ alignSelf: 'center', width: '46%', height: 5, borderRadius: 3, backgroundColor: c.popCream, opacity: 0.8, marginBottom: 6 }} />
              <Pressable accessibilityRole="button" accessibilityLabel={a.title} onPress={() => { tap(); to.art(a.id); }}
                style={({ pressed }) => ({ flex: 1, backgroundColor: c.paper, padding: 6, shadowColor: c.shadow, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 8 }, elevation: 6, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <Image source={{ uri: picture(a) }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

// ---------------- Ribbon: pieces ride a band that never stops; the name sits across it ----------------
const TILE_W = 118, TILE_H = 148, TILE_GAP = 10;

function Marquee({ children, span, seconds, reverse }: { children: React.ReactNode; span: number; seconds: number; reverse?: boolean }) {
  const x = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (still || span <= 0) return;
    x.set(0);
    x.set(withRepeat(withTiming(1, { duration: seconds * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [span, seconds, still, x]);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: reverse ? -span + x.value * span : -x.value * span }] }));
  return <Animated.View style={[{ flexDirection: 'row' }, moving]}>{children}</Animated.View>;
}

export function RibbonLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const [wordsSpan, setWordsSpan] = useState(0);
  const pieces = feed.art.slice(0, 8);
  if (!pieces.length) return null;
  const span = pieces.length * (TILE_W + TILE_GAP);
  const words = (feed.albums.length ? feed.albums.map((a) => a.name) : ['Numbered', 'Framed', 'Delivered']).join('  ✦  ') + '  ✦  ';
  return (
    <View style={{ gap: 6, paddingVertical: 14, overflow: 'hidden' }}>
      <View style={{ marginHorizontal: -30, paddingVertical: 14, backgroundColor: c.popYellow, transform: [{ rotate: '-4deg' }] }}>
        <Marquee span={span} seconds={pieces.length * 3.2}>
          {[...pieces, ...pieces].map((a, i) => (
            <Pressable key={`${a.id}-${i}`} accessibilityRole="button" accessibilityLabel={a.title} accessibilityElementsHidden={i >= pieces.length}
              onPress={() => { tap(); to.art(a.id); }} style={{ width: TILE_W, height: TILE_H, marginRight: TILE_GAP, borderRadius: 16, overflow: 'hidden', backgroundColor: c.paper, borderWidth: 3, borderColor: c.popInk }}>
              <Image source={{ uri: picture(a) }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
            </Pressable>
          ))}
        </Marquee>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text weight={900} size={58} color="popInk" style={{ letterSpacing: -3, backgroundColor: c.popYellow, paddingHorizontal: 14, lineHeight: 64 }}>uncollos</Text>
        </View>
      </View>
      <View style={{ marginHorizontal: -30, paddingVertical: 10, backgroundColor: c.popInk, transform: [{ rotate: '3deg' }] }}>
        <Marquee span={wordsSpan} seconds={Math.max(12, wordsSpan / 40)} reverse>
          {[0, 1].map((k) => (
            <View key={k} onLayout={k === 0 ? (e) => setWordsSpan(e.nativeEvent.layout.width) : undefined}>
              <Text weight={800} size={18} color="popYellow" lines={1}>{words}</Text>
            </View>
          ))}
        </Marquee>
      </View>
      <View style={{ alignItems: 'center', paddingTop: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="See all the art" onPress={() => { tap(); to.allArt(); }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.soft, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }}>
          <Text weight={800} size={13}>See all the art</Text><Icon name="next" size={16} />
        </Pressable>
      </View>
    </View>
  );
}

// ---------------- Magazine: a cover, a big headline and the story of the week ----------------
function week(d = new Date()) {
  const start = new Date(d.getFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
}

export function MagazineLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { width } = useWindowDimensions();
  const album: Album | undefined = feed.albums[0];
  const inAlbum = album ? feed.art.filter((a) => a.category === album.name) : [];
  const lead = inAlbum[0] ?? feed.art[0];
  if (!lead) return null;
  const more = feed.albums.slice(1, 4);
  const names = inAlbum.slice(0, 3).map((a) => a.title);
  const open = () => (album ? to.album(album.name) : to.art(lead.id));
  return (
    <View style={{ gap: 12 }}>
      <Animated.View entering={FadeIn.duration(500)} style={{ marginHorizontal: 16, borderRadius: 26, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, padding: 18, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Text weight={900} size={34} style={{ letterSpacing: 3, lineHeight: 36 }}>UNCOLLOS</Text>
          <Text weight={700} size={11} color="muted">Issue {week()} · {new Date().toLocaleDateString([], { month: 'long' })}</Text>
        </View>
        <View style={{ height: 3, backgroundColor: c.ink }} />
        <Text weight={900} size={30} accessibilityRole="header" style={{ letterSpacing: -0.8, lineHeight: 33 }}>{album ? `The ${album.name} issue` : 'New on the walls'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={album ? `Open ${album.name}` : lead.title} onPress={() => { tap(); open(); }}
          style={{ height: Math.round((width - 68) * 1.05), backgroundColor: c.soft, borderWidth: 4, borderColor: c.ink }}>
          <Image source={{ uri: picture(lead) }} contentFit={lead.framed ? 'contain' : 'cover'} cachePolicy="memory-disk" style={{ flex: 1 }} />
        </Pressable>
        <Text weight={700} size={15}>{lead.title}</Text>
        <Text weight={500} size={13} color="muted" style={{ lineHeight: 19 }}>
          {album ? `${album.count} pieces, numbered and framed to order.${names.length > 1 ? ` Inside: ${names.join(', ')}.` : ''}` : 'Numbered and framed to order. When every copy is sold, it is gone.'}
        </Text>
      </Animated.View>
      {more.length ? (
        <View style={{ marginHorizontal: 16, gap: 8 }}>
          <Text weight={800} size={12} color="muted" style={{ letterSpacing: 1.5 }}>IN THIS ISSUE</Text>
          {more.map((al, i) => (
            <Pressable key={al.name} accessibilityRole="button" accessibilityLabel={`${al.name}, ${al.count} pieces`} onPress={() => { tap(); to.album(al.name); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: c.line }}>
              <Text weight={900} size={22} color="muted" style={{ width: 30 }}>{i + 2}</Text>
              {al.covers[0] ? <Image source={{ uri: al.covers[0] }} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 8 }} /> : null}
              <View style={{ flex: 1 }}><Text weight={800} size={15} lines={1}>{al.name}</Text><Text weight={600} size={11} color="muted">{al.count} pieces</Text></View>
              <Icon name="next" size={18} color="muted" />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------- Night: a dark room, spotlights on three pieces, warm light ----------------
export function NightLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { width } = useWindowDimensions();
  const W = width - 32, H = Math.round(W * 1.02), col = W / 3;
  const three = feed.art.length >= 3 ? [feed.art[1], feed.art[0], feed.art[2]] : feed.art.slice(0, 1);
  if (!three.length) return null;
  const middle = feed.art[0];
  return (
    <View style={{ marginHorizontal: 16, height: H, borderRadius: 28, backgroundColor: c.nightRoom, overflow: 'hidden' }}>
      <View style={{ padding: 18, gap: 2 }}>
        <Text weight={600} size={12} color="paper" style={{ opacity: 0.6 }}>Good evening</Text>
        <Text weight={900} size={24} color="paper" accessibilityRole="header" style={{ letterSpacing: -0.5 }}>Lights down, art up</Text>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center' }}>
        {three.map((a, i) => {
          const big = a.id === middle.id;
          const pw = col * (big ? 0.8 : 0.66), ph = pw * (big ? 1.3 : 1.25);
          return (
            <View key={a.id} style={{ width: col, alignItems: 'center' }}>
              <Animated.View entering={FadeIn.delay(300 + i * 350).duration(1100)} pointerEvents="none" style={{ position: 'absolute', top: -70, width: col * 1.3, height: H * 0.78 }}>
                <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`cone${i}`} x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor={c.popYellow} stopOpacity={0.55} />
                      <Stop offset="1" stopColor={c.popYellow} stopOpacity={0} />
                    </LinearGradient>
                  </Defs>
                  <Polygon points="44,0 56,0 100,100 0,100" fill={`url(#cone${i})`} />
                </Svg>
              </Animated.View>
              <Animated.View entering={FadeIn.delay(500 + i * 350).duration(900)} style={{ marginTop: big ? 18 : 40 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={a.title} onPress={() => { tap(); to.art(a.id); }}
                  style={{ width: pw, height: ph, backgroundColor: c.paper, padding: 4, shadowColor: c.popYellow, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 8 }}>
                  <Image source={{ uri: picture(a) }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
                </Pressable>
              </Animated.View>
            </View>
          );
        })}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${middle.title}`} onPress={() => { tap(); to.art(middle.id); }} style={{ padding: 18, paddingTop: 6, alignItems: 'center', gap: 2 }}>
        <Text weight={800} size={15} color="paper" lines={1}>{middle.title}</Text>
        <Text weight={600} size={11} color="paper" style={{ opacity: 0.6 }}>{middle.category} · tap to open</Text>
      </Pressable>
    </View>
  );
}

// ---------------- Festive: string lights, wrapped albums, the season's picks ----------------
const TONES: Record<NonNullable<HomeLook['tone']>, { bg: ColorName; ink: ColorName; bow: ColorName }> = {
  red: { bg: 'festiveRed', ink: 'paper', bow: 'popYellow' },
  coral: { bg: 'popCoral', ink: 'popInk', bow: 'paper' },
  green: { bg: 'popGreen', ink: 'popInk', bow: 'paper' },
  yellow: { bg: 'popYellow', ink: 'popInk', bow: 'festiveRed' },
  blue: { bg: 'popBlue', ink: 'popInk', bow: 'popYellow' },
};
const BULBS: ColorName[] = ['popYellow', 'paper', 'popGreen', 'popYellow', 'popCoral', 'paper'];

function Bulb({ colour, index }: { colour: ColorName; index: number }) {
  const { c } = useTheme();
  const glow = useSharedValue(1);
  const still = useReducedMotion();
  useEffect(() => {
    if (still) return;
    glow.set(withDelay(index * 140, withRepeat(withSequence(withTiming(0.35, { duration: 700 }), withTiming(1, { duration: 700 })), -1, true)));
    return () => cancelAnimation(glow);
  }, [glow, index, still]);
  const lit = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View style={[{ width: 11, height: 14, borderRadius: 6, backgroundColor: c[colour], marginTop: index % 2 ? 6 : 0 }, lit]} />;
}

export function FestiveLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { width } = useWindowDimensions();
  const tone = TONES[feed.look?.tone ?? 'red'] ?? TONES.red;
  const lead = feed.art[0];
  if (!lead) return null;
  const gifts = feed.albums.slice(0, 2);
  const giftW = (width - 32 - 36 - 10) / 2;
  return (
    <Animated.View entering={FadeIn.duration(500)} style={{ marginHorizontal: 16, borderRadius: 28, backgroundColor: c[tone.bg], padding: 18, gap: 14, overflow: 'hidden' }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ position: 'absolute', left: -18, right: -18, top: 4, height: 1.5, backgroundColor: c[tone.ink], opacity: 0.4 }} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {Array.from({ length: 14 }, (_, i) => <Bulb key={i} index={i} colour={BULBS[i % BULBS.length]} />)}
        </View>
      </View>
      <Text weight={900} size={30} color={tone.ink} accessibilityRole="header" style={{ letterSpacing: -0.8, lineHeight: 34 }}>{feed.look?.words || 'Picks for the season'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={lead.title} onPress={() => { tap(); to.art(lead.id); }}
        style={{ height: Math.round((width - 68) * 0.95), borderRadius: 20, overflow: 'hidden', backgroundColor: c.paper }}>
        <Image source={{ uri: picture(lead) }} contentFit={lead.framed ? 'contain' : 'cover'} cachePolicy="memory-disk" style={{ flex: 1 }} />
      </Pressable>
      {gifts.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {gifts.map((al) => (
            <Pressable key={al.name} accessibilityRole="button" accessibilityLabel={`${al.name}, ${al.count} pieces`} onPress={() => { tap(); to.album(al.name); }} style={{ width: giftW, gap: 6 }}>
              <View style={{ height: giftW, borderRadius: 16, overflow: 'hidden', backgroundColor: c.paper }}>
                {al.covers[0] ? <Image source={{ uri: al.covers[0] }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} /> : null}
                {/* the ribbon round the present */}
                <View style={{ position: 'absolute', left: '44%', top: 0, bottom: 0, width: '12%', backgroundColor: c[tone.bow] }} />
                <View style={{ position: 'absolute', top: '44%', left: 0, right: 0, height: '12%', backgroundColor: c[tone.bow] }} />
              </View>
              <Text weight={800} size={13} color={tone.ink} lines={1}>{al.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Shop the picks" onPress={() => { tap(); to.allArt(); }}
        style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.popInk, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 }}>
        <Text weight={800} size={14} color="paper">Shop the picks</Text><Icon name="next" size={16} color="paper" />
      </Pressable>
    </Animated.View>
  );
}

// ---------------- Bento: tiles of different sizes, a bit of everything ----------------
export function BentoLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const router = useRouter();
  const { saved } = useStore();
  const { width } = useWindowDimensions();
  const colW = Math.floor((width - 32 - 10) / 2), bigH = Math.round(colW * 1.35), smallH = (bigH - 10) / 2;
  const lead = feed.art[0];
  if (!lead) return null;
  const event = feed.events[0], piece = feed.furniture[0], album = feed.albums[0];
  const tile = (colour: ColorName, h: number, label: string, onPress: () => void, children: React.ReactNode, w: number | '100%' = colW, delay = 0) => (
    <Animated.View entering={FadeInDown.delay(delay).duration(450)} style={{ width: w }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }}
        style={({ pressed }) => ({ height: h, borderRadius: 22, backgroundColor: c[colour], padding: 14, overflow: 'hidden', justifyContent: 'flex-end', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        {children}
      </Pressable>
    </Animated.View>
  );
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {tile('soft', bigH, `Piece of the day: ${lead.title}`, () => to.art(lead.id), (
          <>
            <Image source={{ uri: picture(lead) }} contentFit="cover" cachePolicy="memory-disk" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
            <View style={{ alignSelf: 'flex-start', backgroundColor: c.scrim, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text weight={600} size={10} color="scrimInk">Piece of the day</Text>
              <Text weight={800} size={13} color="scrimInk" lines={1}>{lead.title}</Text>
            </View>
          </>
        ))}
        <View style={{ gap: 10 }}>
          {event
            ? tile('popCoral', smallH, `${event.title}, an event`, () => to.event(event.id), (
              <><Icon name="ticket" size={20} color="popInk" /><Text weight={800} size={15} color="popInk" lines={2} style={{ marginTop: 6 }}>{event.title}</Text><Text weight={600} size={11} color="popInk" lines={1} style={{ opacity: 0.7 }}>{event.city}</Text></>
            ), colW, 80)
            : tile('soft', smallH, 'Events', () => router.navigate('/events' as Href), (
              <><Icon name="ticket" size={20} color="muted" /><Text weight={800} size={15} color="muted" style={{ marginTop: 6 }}>Events</Text><Text weight={600} size={11} color="muted">Nothing on yet</Text></>
            ), colW, 80)}
          {tile('popYellow', smallH, 'Memes', () => router.navigate('/memes' as Href), (
            <><Icon name="smile" size={20} color="popInk" /><Text weight={900} size={17} color="popInk" style={{ marginTop: 6 }}>Memes</Text><Text weight={600} size={11} color="popInk" style={{ opacity: 0.7 }}>From ₦100</Text></>
          ), colW, 140)}
        </View>
      </View>
      {piece ? tile('popBlue', 150, `${piece.name}, furniture`, () => to.furniture(piece.id), (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12, flex: 1 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text weight={600} size={11} color="popInk">Furniture, made to order</Text>
            <Text weight={900} size={18} color="popInk" lines={2}>{piece.name}</Text>
            <Text weight={700} size={12} color="popInk">{furniturePrice(piece.price)}</Text>
          </View>
          <Image source={{ uri: piece.pictures[0].thumbUrl ?? piece.pictures[0].imageUrl }} contentFit="cover" cachePolicy="memory-disk" style={{ width: 120, height: 122, borderRadius: 16 }} />
        </View>
      ), '100%', 200) : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {album ? tile('popGreen', 140, `${album.name}, ${album.count} pieces`, () => to.album(album.name), (
          <>
            <View style={{ flexDirection: 'row', marginBottom: 'auto' }}>
              {album.covers.slice(0, 3).map((u, i) => <Image key={u} source={{ uri: u }} contentFit="cover" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: c.popGreen, marginLeft: i ? -12 : 0 }} />)}
            </View>
            <Text weight={900} size={16} color="popInk" lines={1}>{album.name}</Text><Text weight={600} size={11} color="popInk" style={{ opacity: 0.7 }}>{album.count} pieces</Text>
          </>
        ), colW, 260) : null}
        {tile('popLilac', 140, 'Saved', () => router.navigate('/saved' as Href), (
          <><Icon name="bookmark" size={20} color="popInk" /><Text weight={900} size={26} color="popInk" style={{ marginTop: 'auto' }}>{saved.length}</Text><Text weight={600} size={11} color="popInk" style={{ opacity: 0.7 }}>Saved</Text></>
        ), album ? colW : '100%', 320)}
      </View>
    </View>
  );
}
