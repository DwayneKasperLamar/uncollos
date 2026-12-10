import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { FramedArt } from '@/components/FramedArt';
import { ArtPicture } from '@/components/Shaped';
import { GoogleButton } from '@/components/GoogleButton';
import { Screen } from '@/components/Screen';
import { Button, Text } from '@/components/ui';
import { listArtworks } from '@/lib/api';
import type { Artwork } from '@/lib/types';
import { useTheme } from '@/lib/theme';

export default function Welcome() {
  const router = useRouter();
  const { c } = useTheme();
  const [art, setArt] = useState<Artwork | null>(null);
  const turn = useSharedValue(-14);
  useEffect(() => { listArtworks(undefined, 0, 1).then((p) => setArt(p.items[0] ?? null)).catch(() => {}); }, []);
  useEffect(() => { turn.value = withRepeat(withSequence(withTiming(14, { duration: 3800, easing: Easing.inOut(Easing.sin) }), withTiming(-14, { duration: 3800, easing: Easing.inOut(Easing.sin) })), -1); }, [turn]);
  const sway = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${turn.value}deg` }, { rotateX: '3deg' }] }));

  return (
    <Screen>
      <View style={{ flex: 1, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8 }}>
          <Image source={require('../../../assets/images/logo.png')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent }} accessibilityLabel="Uncollos logo" />
          <Text weight={900} size={17}>UNCOLLOS</Text>
        </View>
        {/* TODO(3D): replace this swaying flat frame with the real three.js frame (see docs/architecture build plan, step 6). */}
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {art && <Animated.View style={sway}>{art.framed ? <View style={{ width: 200 }}><ArtPicture art={art} /></View> : <FramedArt art={art} colour="black" style="gallery" width={190} />}</Animated.View>}
        </View>
        <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 10, paddingBottom: 12 }}>
          <Text weight={900} size={34} style={{ lineHeight: 36, letterSpacing: -0.8 }}>Art for your walls.</Text>
          <Text color="muted" size={13} weight={500}>Pick a piece, see it framed, and we make it and bring it to your door.</Text>
          <Button label="Continue with email" onPress={() => router.push('/sign-up')} style={{ marginTop: 8 }} />
          <GoogleButton />
          <Pressable accessibilityRole="link" accessibilityLabel="Log in" onPress={() => router.push('/log-in')} style={{ paddingVertical: 8 }}>
            <Text color="muted" size={12} align="center" weight={500}>
              Have an account? <Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Log in</Text>
            </Text>
          </Pressable>
        </Animated.View>
      </View>
    </Screen>
  );
}
