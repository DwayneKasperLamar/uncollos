import { Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ArtImage } from './ArtImage';
import { Icon } from './icons';
import { Text, money, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork } from '@/lib/types';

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
      <Pressable accessibilityRole="button" accessibilityLabel={`${art.title}, from ${money(art.fromPrice)}`} onPress={onOpen} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
          <ArtImage art={art} />
        </View>
        <Text weight={700} size={12} style={{ marginTop: 6 }} lines={1}>{art.title}</Text>
        <Text weight={500} size={11} color="muted">from {money(art.fromPrice)}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `Remove ${art.title} from saved` : `Save ${art.title}`}
        accessibilityState={{ selected: saved }}
        onPress={() => { tap(); onToggleSave(); }}
        hitSlop={8}
        style={{ position: 'absolute', top: 7, right: 7, width: 30, height: 30, borderRadius: 15, backgroundColor: c.over, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="heart" size={15} color="overInk" fill={saved} />
      </Pressable>
    </Animated.View>
  );
}
