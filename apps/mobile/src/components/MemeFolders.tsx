// The Memes look from the drawing (2026-12-25): packs as flat colour folders with memes peeking out that hop up when the page opens
// and leap out when tapped, single memes as square tiles, all on faint squared paper. Prices are the server's.
import { useEffect, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Text, money, tap } from './ui';
import type { Meme, MemePack } from '@/lib/memes';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';

export const FOLDER_COLOURS: ColorName[] = ['popYellow', 'popBlue', 'popOrange', 'popLilac', 'popGreen', 'popCoral'];

/** Faint squared paper behind a page. */
export function GridPaper({ step = 30 }: { step?: number }) {
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  const cols = Math.ceil(width / step), rows = Math.ceil((height * 1.2) / step);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      {Array.from({ length: cols }, (_, i) => <View key={`v${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: i * step, width: 1, backgroundColor: c.gridLine }} />)}
      {Array.from({ length: rows }, (_, i) => <View key={`h${i}`} style={{ position: 'absolute', left: 0, right: 0, top: i * step, height: 1, backgroundColor: c.gridLine }} />)}
    </View>
  );
}

/** One card peeking out of a folder. Hops up once when shown (`delay`), and leaps high when `leap` changes. */
function Peek({ uri, left, top, w, h, rot, delay, leap }: { uri: string; left: number; top: number; w: number; h: number; rot: number; delay: number; leap: number }) {
  const { c } = useTheme();
  const y = useSharedValue(h * 0.55);
  const lift = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(delay, withSpring(0, { damping: 9, stiffness: 140 }));
  }, [delay, y]);
  useEffect(() => {
    if (!leap) return;
    lift.value = withSequence(withTiming(-h * 0.7, { duration: 180, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 8, stiffness: 160 }));
  }, [leap, lift, h]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value + lift.value }, { rotate: `${rot}deg` }, { scale: 1 - lift.value / (h * 6) }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left, top, width: w, height: h, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: c.paper, backgroundColor: c.soft }, style]}>
      <Image source={{ uri }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
    </Animated.View>
  );
}

/** A pack as a folder. `index` picks its colour and staggers its hop. */
export function MemeFolder({ pack, index, width, leap, onPress }: { pack: MemePack; index: number; width: number; leap: number; onPress: () => void }) {
  const { c } = useTheme();
  const colour = FOLDER_COLOURS[index % FOLDER_COLOURS.length];
  const W = width, H = Math.round(width * 0.9);
  const cw = Math.round(W * 0.36), ch = Math.round(W * 0.44);
  const covers = pack.covers.slice(0, 3);
  const spots = [{ l: W * 0.1, t: H * 0.06, r: -11 }, { l: W * 0.32, t: H * 0.0, r: -2 }, { l: W * 0.54, t: H * 0.07, r: 10 }];
  const placed = covers.length === 1 ? [spots[1]] : covers.length === 2 ? [spots[0], spots[2]] : spots;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${pack.title}, a pack of ${pack.count} memes, ${pack.owned ? 'yours' : money(pack.price)}`}
      onPress={() => { tap(); onPress(); }} style={({ pressed }) => ({ width: W, height: H, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      {/* the back of the folder and its tab, a shade darker */}
      <View style={{ position: 'absolute', left: 0, top: H * 0.16, width: W * 0.44, height: H * 0.2, borderRadius: 12, backgroundColor: c[colour] }}>
        <View style={{ flex: 1, borderRadius: 12, backgroundColor: c.shadow, opacity: 0.16 }} />
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, top: H * 0.24, bottom: H * 0.2, borderRadius: 16, backgroundColor: c[colour] }}>
        <View style={{ flex: 1, borderRadius: 16, backgroundColor: c.shadow, opacity: 0.16 }} />
      </View>
      {covers.map((u, i) => <Peek key={u} uri={u} left={placed[i].l} top={placed[i].t} w={cw} h={ch} rot={placed[i].r} delay={120 + index * 90 + i * 70} leap={leap} />)}
      {/* the front, with a raised step on the right like a paper folder */}
      <View style={{ position: 'absolute', left: W * 0.46, right: 0, top: H * 0.4, height: H * 0.2, borderTopLeftRadius: 14, borderTopRightRadius: 16, backgroundColor: c[colour] }} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: H * 0.47, bottom: 0, borderRadius: 16, borderTopRightRadius: 0, backgroundColor: c[colour], padding: 12, justifyContent: 'flex-end', shadowColor: c.shadow, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
        <Text weight={800} size={15} color="popInk" lines={1}>{pack.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text weight={600} size={11} color="popInk" style={{ opacity: 0.7 }}>{pack.count} memes</Text>
          <View style={{ backgroundColor: c.paper, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text weight={800} size={10} color="popInk">{pack.owned ? 'Yours' : money(pack.price)}</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/** A single meme as a square tile, like a collection grid. */
export function MemeSquare({ meme, size, onPress }: { meme: Meme; size: number; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${meme.title}, ${meme.owned ? 'yours' : money(meme.price)}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: 14, overflow: 'hidden', backgroundColor: c.soft, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <Image source={{ uri: meme.previewUrl }} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={meme.previewUrl} style={{ flex: 1 }} accessibilityLabel={meme.title} />
      <View style={{ position: 'absolute', bottom: 6, right: 6, backgroundColor: c.scrim, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
        <Text weight={800} size={9} color="scrimInk">{meme.owned ? 'Yours' : money(meme.price)}</Text>
      </View>
    </Pressable>
  );
}

/** Underlined tabs, like Items | Info. */
export function Tabs<T extends string>({ tabs, on, onPick }: { tabs: { key: T; label: string }[]; on: T; onPick: (t: T) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line }}>
      {tabs.map((t) => (
        <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: t.key === on }} onPress={() => { tap(); onPick(t.key); }}
          style={{ flex: 1, alignItems: 'center', paddingVertical: 11, borderBottomWidth: 2, borderBottomColor: t.key === on ? c.ink : 'transparent', marginBottom: -1 }}>
          <Text weight={t.key === on ? 800 : 600} size={14} color={t.key === on ? 'ink' : 'muted'}>{t.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The top of a pack or meme page: a square picture, a big name and a line under it. */
export function CollectionHead({ uri, title, line, children }: { uri?: string; title: string; line: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ width: 68, height: 68, borderRadius: 16, overflow: 'hidden', backgroundColor: c.soft }}>
        {uri ? <Image source={{ uri }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} /> : null}
      </View>
      <View style={{ gap: 2 }}>
        <Text weight={900} size={26} style={{ letterSpacing: -0.6 }} accessibilityRole="header">{title}</Text>
        <Text color="muted" size={14} weight={600}>{line}</Text>
      </View>
      {children}
    </View>
  );
}
