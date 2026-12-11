import { useEffect, useState } from 'react';
import { ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FramedArt } from '@/components/FramedArt';
import { GoogleButton } from '@/components/GoogleButton';
import { ArtPicture } from '@/components/Shaped';
import { OnBlur } from '@/components/Shop';
import { Button, Text } from '@/components/ui';
import { listArtworks } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import type { Artwork } from '@/lib/types';

// Three pages you swipe. The picture area runs to the top edge with rounded lower corners; the words, the dots and the buttons sit below,
// and the buttons stay put while the pages change. Words are the defaults until staff can edit them in the Atelier.
const PAGES = [
  { title: 'Art for your walls.', line: 'Pick a piece, see it framed, and we make it and bring it to your door.' },
  { title: 'See it before it is yours.', line: 'Turn the frame, get close to the corner and see the glass, the mount and the wood.' },
  { title: 'Made in small numbers.', line: 'Each piece is made in a few copies only. Yours has its own number, and when they are gone, they are gone.' },
];

const pictureOf = (a: Artwork) => (a.framed && a.trimmedUrl ? a.trimmedUrl : a.thumbUrl ?? a.imageUrl) ?? null;

export default function Welcome() {
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [art, setArt] = useState<Artwork[]>([]);
  const [page, setPage] = useState(0);
  const turn = useSharedValue(-14);
  useEffect(() => { listArtworks(undefined, 0, 8).then((p) => setArt(p.items)).catch(() => {}); }, []);
  useEffect(() => { turn.value = withRepeat(withSequence(withTiming(14, { duration: 3800, easing: Easing.inOut(Easing.sin) }), withTiming(-14, { duration: 3800, easing: Easing.inOut(Easing.sin) })), -1); }, [turn]);
  const sway = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${turn.value}deg` }, { rotateX: '3deg' }] }));

  const heroH = Math.round(Math.min(height * 0.44, 380));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 12) }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flexGrow: 1 }}
        onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={{ width }}>
            <View style={{ height: heroH, backgroundColor: c.soft, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' }}>
              {i === 0 ? <Collage art={art} width={width} height={heroH} /> : null}
              {i === 1 ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top }}>
                  {art[0] && <Animated.View style={sway}>{art[0].framed ? <View style={{ width: 190 }}><ArtPicture art={art[0]} /></View> : <FramedArt art={art[0]} colour="black" style="gallery" width={170} />}</Animated.View>}
                </View>
              ) : null}
              {i === 2 ? <Stack art={art} width={width} height={heroH} /> : null}
              {i === 1 ? <View style={{ position: 'absolute', bottom: 14, alignSelf: 'center', backgroundColor: c.scrim, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}><Text weight={800} size={10} color="scrimInk">It turns by itself</Text></View> : null}
            </View>
            <View style={{ paddingHorizontal: 28, paddingTop: 22, alignItems: 'center', gap: 8 }}>
              <Text weight={900} size={27} align="center" accessibilityRole="header" style={{ letterSpacing: -0.7, lineHeight: 30 }}>{p.title}</Text>
              <Text color="muted" size={13} weight={500} align="center" style={{ maxWidth: 290 }}>{p.line}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, paddingBottom: 14 }}>
        {PAGES.map((p, i) => <View key={p.title} style={{ width: i === page ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === page ? c.accent : c.line }} />)}
      </View>

      <View style={{ paddingHorizontal: 20, gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Sign up" onPress={() => router.push('/sign-up')} style={{ flex: 1 }} />
          <Button label="Log in" variant="soft" onPress={() => router.push('/log-in')} style={{ flex: 1 }} />
        </View>
        <GoogleButton />
        <Text color="muted" size={11} weight={500} align="center" style={{ opacity: 0.5, paddingTop: 4 }}>Terms of use  |  Privacy Policy · Soon</Text>
      </View>
    </View>
  );
}

/** Real pieces in rounded shapes, each shown whole. */
function Collage({ art, width, height }: { art: Artwork[]; width: number; height: number }) {
  const top = useSafeAreaInsets().top;
  const room = height - top;
  const shapes = [
    { l: -0.04, t: 0.02, w: 0.36, h: 0.42, r: 80 },
    { l: 0.3, t: 0.0, w: 0.4, h: 0.38, r: 60 },
    { l: 0.7, t: 0.04, w: 0.34, h: 0.4, r: 70 },
    { l: 0.1, t: 0.5, w: 0.42, h: 0.46, r: 40 },
    { l: 0.54, t: 0.46, w: 0.4, h: 0.5, r: 90 },
  ];
  return (
    <View style={{ flex: 1 }}>
      {shapes.map((s, i) => {
        const a = art[i];
        if (!a) return null;
        return (
          <OnBlur key={a.id} uri={pictureOf(a)} inset={{ top: 14, bottom: 14, side: 14 }}
            style={{ position: 'absolute', left: s.l * width, top: top + s.t * room, width: s.w * width, height: s.h * room, borderRadius: s.r }} />
        );
      })}
    </View>
  );
}

/** Pieces stacked and turned a little, the top one tagged with its edition. */
function Stack({ art, width, height }: { art: Artwork[]; width: number; height: number }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const cardW = Math.min(130, width * 0.34), cardH = Math.round(cardW * 1.32);
  const top = insets.top + 10;
  const place = [
    { left: width * 0.5 - cardW - 6, top: top + 10, rot: '-9deg' },
    { left: width * 0.5 - 4, top: top, rot: '8deg' },
    { left: width * 0.5 - cardW / 2, top: Math.min(top + 62, height - cardH - 14), rot: '0deg' },
  ];
  return (
    <View style={{ flex: 1 }}>
      {place.map((p, i) => {
        const a = art[i + 4] ?? art[i];
        if (!a) return null;
        return (
          <View key={a.id} style={{ position: 'absolute', left: p.left, top: p.top, width: cardW, height: cardH, transform: [{ rotate: p.rot }] }}>
            <OnBlur uri={pictureOf(a)} inset={{ top: 14, bottom: 14, side: 12 }} style={{ flex: 1, borderRadius: 20 }}>
              {i === 2 && a.editionSize ? (
                <View style={{ position: 'absolute', left: 8, top: 8, backgroundColor: c.scrim, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                  <Text weight={800} size={9} color="scrimInk">{a.editionSize === 1 ? 'Single release' : `Edition of ${a.editionSize}`}</Text>
                </View>
              ) : null}
            </OnBlur>
          </View>
        );
      })}
    </View>
  );
}
