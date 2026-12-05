import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ArtImage } from './ArtImage';
import { Icon } from './icons';
import { GlassFill, Text, money, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork, Example } from '@/lib/types';

// Two columns of different heights, like Pinterest: each piece goes into the shorter column.
export function Masonry({ items, saved, onOpen, onToggleSave }: { items: Artwork[]; saved: string[]; onOpen: (a: Artwork) => void; onToggleSave: (a: Artwork) => void }) {
  const cols: Artwork[][] = [[], []];
  const heights = [0, 0];
  items.forEach((a) => {
    const i = heights[0] <= heights[1] ? 0 : 1;
    cols[i].push(a);
    heights[i] += a.ratio[1] / a.ratio[0] + 0.28;
  });
  let n = 0;
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      {cols.map((col, ci) => (
        <View key={ci} style={{ flex: 1, gap: 14 }}>
          {col.map((a) => (
            <Card key={a.id} art={a} index={n++} saved={saved.includes(a.id)} onOpen={() => onOpen(a)} onToggleSave={() => onToggleSave(a)} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Card({ art, index, saved, onOpen, onToggleSave }: { art: Artwork; index: number; saved: boolean; onOpen: () => void; onToggleSave: () => void }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 55).duration(450)}>
      <Pressable accessibilityRole="button" accessibilityLabel={art.fromPrice == null ? `${art.title}, price soon` : `${art.title}, from ${money(art.fromPrice)}`} onPress={onOpen} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
          <ArtImage art={art} />
        </View>
        <Text weight={700} size={12} style={{ marginTop: 6 }} lines={1}>{art.title}</Text>
        <Text weight={500} size={11} color="muted">{art.fromPrice == null ? '[price soon]' : `from ${money(art.fromPrice)}`}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `Remove ${art.title} from saved` : `Save ${art.title}`}
        accessibilityState={{ selected: saved }}
        onPress={() => { tap(); onToggleSave(); }}
        hitSlop={8}
        style={{ position: 'absolute', top: 7, right: 7, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' }}
      >
        <GlassFill round={15} />
        <View pointerEvents="none"><Icon name="heart" size={15} fill={saved} /></View>
      </Pressable>
    </Animated.View>
  );
}

// The same two uneven columns for examples (mock-ups): just the picture, no price and no save button, because
// an example is not a product.
export function ExampleMasonry({ items, onOpen }: { items: Example[]; onOpen: (e: Example) => void }) {
  const { c } = useTheme();
  const cols: Example[][] = [[], []];
  const heights = [0, 0];
  items.forEach((e) => {
    const i = heights[0] <= heights[1] ? 0 : 1;
    cols[i].push(e);
    heights[i] += e.ratio[1] / e.ratio[0] + 0.08;
  });
  let n = 0;
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      {cols.map((col, ci) => (
        <View key={ci} style={{ flex: 1, gap: 8 }}>
          {col.map((e) => (
            <Animated.View key={e.id} entering={FadeInDown.delay(Math.min(n++, 8) * 55).duration(450)}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Example: ${e.title}`} onPress={() => onOpen(e)} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
                  <ArtImage art={e} />
                </View>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      ))}
    </View>
  );
}
