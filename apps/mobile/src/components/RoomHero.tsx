// The top of Home: real walls with framed art, and the slides staff make, one at a time. These are pictures of rooms, not art for sale.
// The slider never ends and never jumps back: after the last slide comes the first, arriving the same way as any other.
// Each slide picks how it arrives (drawing 2026-12-26): Slide, Fade, Slow zoom, Card toss or Reveal; Mixed takes turns.
import { useCallback, useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, View, useWindowDimensions } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Text, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { SlideAnimation } from '@/lib/types';

const ROOMS = [
  // room1.jpg (a wall with a Chicago Bulls poster) is no longer shown: no other brand's art on our own home.
  { src: require('../../assets/images/home/room2.jpg'), line: 'Frames that make a wall yours' },
  { src: require('../../assets/images/home/room3.jpg'), line: 'A gallery, at home' },
  { src: require('../../assets/images/home/room4.jpg'), line: 'Pick it. We frame it.' },
] as const;

const AUTO_SLIDE_MS = 5000;
// The five ways in, as numbers so the animation can read them on the UI thread.
const WAYS = ['slide', 'fade', 'zoom', 'toss', 'reveal'] as const;
type Way = (typeof WAYS)[number];
const SLIDE = 0, FADE = 1, ZOOM = 2, TOSS = 3, REVEAL = 4;

export type Slide = { key: string; source: ImageSource | number | { uri: string }; label?: string; sub?: string; onPress?: () => void; animation?: SlideAnimation };

/** Big rounded photos, one at a time, with dots. A slide can carry words and lead somewhere. A finger on it pauses it; swipe to move. */
export function Slides({ slides }: { slides: Slide[] }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const w = width - 32, h = Math.round(w * 1.12);
  const count = slides.length;
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const turn = useRef(0); // for Mixed: which way comes next
  // What the UI thread draws: which slide is arriving, which is leaving (-1: none yet), how, which way, and how far along.
  const atV = useSharedValue(0), fromV = useSharedValue(-1), wayV = useSharedValue(FADE), dirV = useSharedValue(1);
  const progress = useSharedValue(1), zoom = useSharedValue(1), fromZoom = useSharedValue(1);
  const atRef = useRef(0);
  // Home hands over a new list each time it draws; the slider keeps the latest without starting its wait again.
  const slidesRef = useRef(slides);
  useEffect(() => { slidesRef.current = slides; }, [slides]);

  const go = useCallback((step: 1 | -1, byHand: boolean) => {
    if (count < 2) return;
    const from = atRef.current, next = (from + step + count) % count;
    const own = slidesRef.current[next]?.animation ?? 'mixed';
    const way: Way = byHand ? 'slide' : own === 'mixed' ? WAYS[turn.current++ % WAYS.length] : own;
    fromZoom.set(zoom.get());
    fromV.set(from); atV.set(next); wayV.set(WAYS.indexOf(way)); dirV.set(step);
    progress.set(0);
    progress.set(withTiming(1, { duration: reduced ? 0 : way === 'toss' ? 650 : 760, easing: Easing.out(Easing.cubic) }));
    zoom.set(1);
    if (way === 'zoom' && !reduced) zoom.set(withTiming(1.12, { duration: AUTO_SLIDE_MS + 900, easing: Easing.linear }));
    atRef.current = next;
    setAt(next);
  }, [count, reduced, atV, fromV, wayV, dirV, progress, zoom, fromZoom]);

  // On by itself every few seconds, for ever. Waits while a finger is on it.
  useEffect(() => {
    if (count < 2 || held) return;
    const timer = setTimeout(() => go(1, false), AUTO_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [count, held, at, go]);

  // Fewer slides than before (staff switched one off): start again from the first.
  useEffect(() => {
    if (atRef.current < count) return;
    atRef.current = 0; atV.set(0); fromV.set(-1); progress.set(1);
    setAt(0);
  }, [count, atV, fromV, progress]);

  // The pictures are fetched once, so each is ready before its turn.
  const urlKey = slides.map((s) => (typeof s.source === 'object' && s.source && 'uri' in s.source ? s.source.uri : '')).join('|');
  useEffect(() => {
    const urls = slidesRef.current.map((s) => (typeof s.source === 'object' && s.source && 'uri' in s.source ? s.source.uri : null)).filter((u): u is string => !!u);
    if (urls.length) void Image.prefetch(urls, 'memory-disk');
  }, [urlKey]);

  // A swipe asks for the next or the one before; the slider answers it like a turn of its own.
  const [asked, setAsked] = useState({ step: 1 as 1 | -1, n: 0 });
  useEffect(() => { if (asked.n) go(asked.step, true); }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const [swipe] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderGrant: () => setHeld(true),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 40) setAsked((a) => ({ step: g.dx < 0 ? 1 : -1, n: a.n + 1 }));
      setHeld(false);
    },
    onPanResponderTerminate: () => setHeld(false),
  }));

  if (count === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <View {...swipe.panHandlers} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}
        style={{ marginHorizontal: 16, height: h, borderRadius: 28, overflow: 'hidden', backgroundColor: c.soft }}>
        {slides.map((s, i) => (
          <Layer key={s.key} slide={s} index={i} live={i === at} w={w} h={h}
            atV={atV} fromV={fromV} wayV={wayV} dirV={dirV} progress={progress} zoom={zoom} fromZoom={fromZoom} />
        ))}
      </View>
      {count > 1 && count <= 12 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }} accessibilityLabel={`Slide ${at + 1} of ${count}`}>
          {slides.map((r, i) => <View key={r.key} style={{ width: i === at ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === at ? c.accent : c.line }} />)}
        </View>
      ) : count > 12 ? (
        <Text weight={700} size={11} color="muted" align="center">{at + 1} / {count}</Text>
      ) : null}
    </View>
  );
}

type LayerProps = {
  slide: Slide; index: number; live: boolean; w: number; h: number;
  atV: SharedValue<number>; fromV: SharedValue<number>; wayV: SharedValue<number>; dirV: SharedValue<number>;
  progress: SharedValue<number>; zoom: SharedValue<number>; fromZoom: SharedValue<number>;
};

/** One slide. Every slide is drawn once and stays; only the arriving and the leaving one are seen, moved by the UI thread. */
function Layer({ slide: s, index: i, live, w, h, atV, fromV, wayV, dirV, progress, zoom, fromZoom }: LayerProps) {
  const { c } = useTheme();
  const outer = useAnimatedStyle(() => {
    const at = atV.value, from = fromV.value, t = progress.value, way = wayV.value, dir = dirV.value;
    const still = { opacity: 0, zIndex: 0, width: w, transform: [{ translateX: 0 }, { rotate: '0deg' }, { scale: 1 }] };
    if (i !== at && i !== from) return still;
    if (i === at) {
      if (from < 0) return { ...still, opacity: 1, zIndex: 2 };
      if (way === SLIDE) return { ...still, opacity: 1, zIndex: 2, transform: [{ translateX: (1 - t) * w * dir }, { rotate: '0deg' }, { scale: 1 }] };
      if (way === TOSS) return { ...still, opacity: 1, zIndex: 1, transform: [{ translateX: 0 }, { rotate: '0deg' }, { scale: 0.94 + 0.06 * t }] };
      if (way === REVEAL) return { ...still, opacity: 1, zIndex: 2, width: Math.max(1, w * t) };
      return { ...still, opacity: t, zIndex: 2 }; // fade, and slow zoom
    }
    // the one leaving
    if (way === SLIDE) return { ...still, opacity: 1, zIndex: 1, transform: [{ translateX: -t * w * dir }, { rotate: '0deg' }, { scale: 1 }] };
    if (way === TOSS) return { ...still, opacity: 1 - 0.9 * t, zIndex: 2, transform: [{ translateX: -1.2 * w * t }, { rotate: `${-14 * t}deg` }, { scale: 1 }] };
    return { ...still, opacity: 1, zIndex: 1 };
  });
  const picture = useAnimatedStyle(() => {
    const leaving = i === fromV.value && i !== atV.value;
    const z = i === atV.value && wayV.value === ZOOM ? zoom.value : leaving ? fromZoom.value : 1;
    return { transform: [{ scale: z }] };
  });
  return (
    <Animated.View pointerEvents={live ? 'auto' : 'none'} accessibilityElementsHidden={!live} importantForAccessibility={live ? 'auto' : 'no-hide-descendants'}
      style={[{ position: 'absolute', left: 0, top: 0, height: h, overflow: 'hidden' }, outer]}>
      <Pressable accessibilityRole={s.onPress ? 'button' : undefined} accessibilityLabel={s.label ?? 'Framed art on a wall'} disabled={!s.onPress} onPress={() => { tap(); s.onPress?.(); }}
        style={{ width: w, height: h, borderRadius: 28, overflow: 'hidden', backgroundColor: c.soft }}>
        <Animated.View style={[{ flex: 1 }, picture]}>
          <Image source={s.source as ImageSource} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
        </Animated.View>
        {s.label ? (
          <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.scrim }}>
            <Text weight={900} size={16} color="scrimInk">{s.label}</Text>
            {s.sub ? <Text weight={600} size={11} color="scrimInk" style={{ opacity: 0.85 }}>{s.sub}</Text> : null}
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** The photos that come with the app. Shown on Home until staff switch a slide of their own on. */
export const BUILT_IN_ROOMS = ROOMS;

export function RoomHero() {
  return <Slides slides={ROOMS.map((r, i) => ({ key: `room-${i}`, source: r.src, label: r.line, animation: 'mixed' as const }))} />;
}
