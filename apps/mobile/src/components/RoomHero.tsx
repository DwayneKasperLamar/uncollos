// The top of Home: real walls with framed art, swiped one at a time. These are pictures of rooms, not art for sale.
import { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { Text, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

const ROOMS = [
  // room1.jpg (a wall with a Chicago Bulls poster) is no longer shown: no other brand's art on our own home.
  { src: require('../../assets/images/home/room2.jpg'), line: 'Frames that make a wall yours' },
  { src: require('../../assets/images/home/room3.jpg'), line: 'A gallery, at home' },
  { src: require('../../assets/images/home/room4.jpg'), line: 'Pick it. We frame it.' },
] as const;

export type Slide = { key: string; source: ImageSource | number | { uri: string }; label?: string; sub?: string; onPress?: () => void };

/** Big rounded photos, swiped one at a time, with dots. A slide can carry words and lead somewhere. */
export function Slides({ slides }: { slides: Slide[] }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  const h = Math.round((width - 32) * 1.12);
  if (slides.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {slides.map((r) => (
          <View key={r.key} style={{ width, paddingHorizontal: 16 }}>
            <Pressable accessibilityRole={r.onPress ? 'button' : undefined} accessibilityLabel={r.label ?? 'Framed art on a wall'} disabled={!r.onPress} onPress={() => { tap(); r.onPress?.(); }}
              style={{ height: h, borderRadius: 28, overflow: 'hidden', backgroundColor: c.soft }}>
              <Image source={r.source as ImageSource} contentFit="cover" transition={200} cachePolicy="memory-disk" style={{ flex: 1 }} />
              {r.label ? (
                <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.scrim }}>
                  <Text weight={900} size={16} color="scrimInk">{r.label}</Text>
                  {r.sub ? <Text weight={600} size={11} color="scrimInk" style={{ opacity: 0.85 }}>{r.sub}</Text> : null}
                </View>
              ) : null}
            </Pressable>
          </View>
        ))}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {slides.map((r, i) => <View key={r.key} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === slide ? c.accent : c.line }} />)}
        </View>
      ) : null}
    </View>
  );
}

/** The photos that come with the app. Shown on Home until staff switch a slide of their own on. */
export const BUILT_IN_ROOMS = ROOMS;

export function RoomHero() {
  return <Slides slides={ROOMS.map((r, i) => ({ key: `room-${i}`, source: r.src, label: r.line }))} />;
}
