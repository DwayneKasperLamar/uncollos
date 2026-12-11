// The top of Home: real walls with framed art, swiped one at a time. These are pictures of rooms, not art for sale.
import { useState } from 'react';
import { View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from 'react-native';
import { Image } from 'expo-image';
import { Text } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';

const ROOMS = [
  { src: require('../../assets/images/home/room1.jpg'), line: 'Frames that make a wall yours' },
  { src: require('../../assets/images/home/room2.jpg'), line: 'Art for every corner' },
  { src: require('../../assets/images/home/room3.jpg'), line: 'A gallery, at home' },
  { src: require('../../assets/images/home/room4.jpg'), line: 'Pick it. We frame it.' },
] as const;

export function RoomHero() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  const h = Math.round((width - 32) * 1.12);
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {ROOMS.map((r, i) => (
          <View key={i} style={{ width, paddingHorizontal: 16 }}>
            <View style={{ height: h, borderRadius: 28, overflow: 'hidden', backgroundColor: c.soft }}>
              <Image source={r.src} contentFit="cover" transition={200} style={{ flex: 1 }} accessibilityLabel="Framed art on a wall" />
              <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.scrim }}>
                <Text weight={900} size={16} color="scrimInk">{r.line}</Text>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
        {ROOMS.map((_, i) => <View key={i} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === slide ? c.accent : c.line }} />)}
      </View>
    </View>
  );
}
