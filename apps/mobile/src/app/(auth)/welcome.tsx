import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, FadeInDown, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleButton } from '@/components/GoogleButton';
import { BUILT_IN_ROOMS } from '@/components/RoomHero';
import { Text, tap } from '@/components/ui';
import { listArtworks } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Artwork } from '@/lib/types';

// The first screen (from the video Dwayne sent, 2026-12-25): tall cards of real pieces drift sideways across the top, the whole page
// takes its colour from a blurred copy of the card in front, and below sit the welcome, one line and a white pill button.
const STEP_MS = 3600; // one card's width of drift

type Card = { key: string; source: ImageSource | number; title: string; line: string };
const pictureOf = (a: Artwork) => (a.framed && a.trimmedUrl ? a.trimmedUrl : a.thumbUrl ?? a.imageUrl) ?? '';

export default function Welcome() {
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [cards, setCards] = useState<Card[]>(BUILT_IN_ROOMS.map((r, i) => ({ key: `room-${i}`, source: r.src, title: r.line, line: 'Uncollos' })));
  const [front, setFront] = useState(0);
  useEffect(() => {
    listArtworks(undefined, 0, 8)
      .then((p) => {
        const art = p.items.filter((a) => pictureOf(a)).slice(0, 6);
        if (art.length >= 3) setCards(art.map((a) => ({ key: a.id, source: { uri: pictureOf(a) }, title: a.title, line: a.category || 'Framed art' })));
      })
      .catch(() => {}); // offline: the room photos that come with the app
  }, []);

  const cardW = Math.round(Math.min(width * 0.5, 230));
  const cardH = Math.round(Math.min(cardW * 1.5, height * 0.46));
  const gap = 12;
  const stride = cardW + gap;
  const drift = useSharedValue(0);
  useEffect(() => {
    drift.value = 0;
    drift.value = withRepeat(withTiming(-stride * cards.length, { duration: STEP_MS * cards.length, easing: Easing.linear }), -1, false);
    const timer = setInterval(() => setFront((f) => (f + 1) % cards.length), STEP_MS);
    return () => { clearInterval(timer); cancelAnimation(drift); };
  }, [cards.length, stride, drift]);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: drift.value }] }));
  const twice = [...cards, ...cards, ...cards]; // drawn three times over, so the drift loops without a gap
  const shownCard = cards[front % cards.length];

  return (
    <View style={{ flex: 1, backgroundColor: c.shadow }}>
      <StatusBar style="light" />
      {/* the page's colour: the card in front, blurred and darkened */}
      <Image key={shownCard.key} source={shownCard.source} blurRadius={60} contentFit="cover" transition={900} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim }} />

      <Animated.View entering={FadeIn.duration(900)} style={{ paddingTop: insets.top + 24, height: insets.top + 24 + cardH + 8, overflow: 'hidden' }}>
        <Animated.View style={[{ flexDirection: 'row', gap, paddingLeft: 24 }, row]}>
          {twice.map((card, i) => (
            <View key={`${card.key}-${i}`} style={{ width: cardW, height: cardH, borderRadius: 26, overflow: 'hidden', backgroundColor: c.over }}>
              <Image source={card.source} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} accessibilityLabel={card.title} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 22, paddingBottom: 14, backgroundColor: c.scrim }}>
                <Text weight={900} size={16} color="scrimInk" lines={2} align="center">{card.title}</Text>
                <Text weight={600} size={10} color="scrimInk" lines={1} align="center" style={{ opacity: 0.75 }}>{card.line}</Text>
              </View>
            </View>
          ))}
        </Animated.View>
      </Animated.View>

      <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 14) + 6, gap: 10 }}>
        <Animated.View entering={FadeInDown.delay(350).duration(700)} style={{ alignItems: 'center', gap: 6 }}>
          <Text weight={600} size={13} color="scrimInk" style={{ opacity: 0.8 }}>Welcome to</Text>
          <Text weight={900} size={38} color="scrimInk" accessibilityRole="header" style={{ letterSpacing: -1.2, lineHeight: 42 }}>Uncollos</Text>
          <Text weight={500} size={13} color="scrimInk" align="center" style={{ opacity: 0.8, maxWidth: 300, lineHeight: 19 }}>
            Art for your walls, framed and brought to your door. Each piece is made in a few copies only.
          </Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(600).duration(700)} style={{ gap: 10, paddingTop: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Get started" onPress={() => { tap(); router.push('/sign-up'); }}
            style={({ pressed }) => ({ alignSelf: 'center', minWidth: 210, height: 52, borderRadius: 26, backgroundColor: c.paper, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <Text weight={800} size={15} color="artInk">Get started</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Log in" onPress={() => { tap(); router.push('/log-in'); }} hitSlop={8} style={{ alignSelf: 'center', padding: 6 }}>
            <Text weight={700} size={13} color="scrimInk">I have an account · <Text weight={900} size={13} color="scrimInk">Log in</Text></Text>
          </Pressable>
          <GoogleButton />
        </Animated.View>
      </View>
    </View>
  );
}
