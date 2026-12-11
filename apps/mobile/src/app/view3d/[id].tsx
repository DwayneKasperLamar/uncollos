import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, View, type GestureResponderEvent } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Frame3D } from '@/components/Frame3D';
import { Icon } from '@/components/icons';
import { Text, tap } from '@/components/ui';
import { getArtwork } from '@/lib/api';
import type { Scene, View as Look } from '@/lib/frame3d';
import { BASE_URL } from '@/lib/config';
import { loadFrames } from '@/lib/frames';
import { useTheme } from '@/lib/theme';
import type { Artwork, Frames } from '@/lib/types';

const ANGLES = { Front: { yaw: 0, pitch: 0 }, Corner: { yaw: -0.62, pitch: 0.16 }, Side: { yaw: -1.32, pitch: 0 }, Back: { yaw: Math.PI, pitch: 0 } };
type Angle = keyof typeof ANGLES;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const spread = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};
// A copy no bigger than 1024 pixels: sharp enough to zoom into, light enough to redraw smoothly.
const smaller = (url: string) => (url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_limit,w_1024,h_1024,q_85,f_jpg/') : url);
// A picture that already has its frame is a photo of the frame on a white background. The object that turns is the framed piece itself.
// The server cuts the paper and shadow away (see `cut` below); this trim is the fallback when it can't.
const framedOnly = (url: string) => (url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/e_trim:12/c_limit,w_1100,h_1100,q_85,f_jpg/') : url);

type Loaded = { art: Artwork; frames: Frames; uri: string; ratio: number };

/** The piece in 3D: drag to turn all the way round, pinch to zoom, or jump to Front, Corner, Side or Back. */
export default function View3D() {
  const { id, colour, style, longIn, shortIn } = useLocalSearchParams<{ id: string; colour?: string; style?: string; longIn?: string; shortIn?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [angle, setAngle] = useState<Angle | null>('Corner');
  const [look, setLook] = useState<Look>({ ...ANGLES.Corner, zoom: 1 });
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [, setPictureShown] = useState(false); // one more drawing once the picture has arrived
  const touch = useRef({ x: 0, y: 0, yaw: 0, pitch: 0, spread: 0, zoom: 1 });
  const taps = useRef({ at: 0, moved: false, fingers: 1 }); // for the double-tap

  useEffect(() => {
    let live = true;
    (async () => {
      const [art, frames] = await Promise.all([getArtwork(id), loadFrames()]);
      if (!art?.imageUrl) throw new Error('no picture');
      let uri = art.framed ? framedOnly(art.imageUrl) : smaller(art.imageUrl);
      if (art.framed && BASE_URL) {
        // The server cuts the white paper and shadow away from a framed photo. When it can't (404), the trimmed photo above is used.
        const cut = `${BASE_URL}/v1/artworks/${id}/cutout`;
        if (await Image.prefetch(cut).catch(() => false)) uri = cut;
      }
      await Image.prefetch(uri).catch(() => {});
      // The picture's own pixels give its true shape; the shape on file is only the nearest one it is sold in.
      const { width, height } = await Image.getSize(uri).catch(() => ({ width: art.ratio[0], height: art.ratio[1] }));
      if (live) setData({ art, frames, uri, ratio: width / height });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [id]);

  const scene = useMemo<Scene | null>(() => {
    if (!data) return null;
    const wood = data.frames.colours.find((x) => x.key === colour) ?? data.frames.colours[0];
    return {
      ratio: data.ratio,
      longCm: (Number(longIn) || 20) * 2.54,
      shortCm: Number(shortIn) ? Number(shortIn) * 2.54 : undefined,
      frame: data.art.framed ? null : { style: style ?? 'classic', hex: wood?.hex ?? '#1B1B1D' },
    };
  }, [data, colour, style, longIn, shortIn]);

  // One finger turns the piece, two fingers zoom. `touch` remembers where the gesture began.
  const begin = (e: GestureResponderEvent) => {
    taps.current.moved = false;
    taps.current.fingers = Math.max(e.nativeEvent.touches.length, 1);
    touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, yaw: look.yaw, pitch: look.pitch, spread: spread(e), zoom: look.zoom };
  };
  const move = (e: GestureResponderEvent) => {
    const t = touch.current, now = spread(e), { pageX, pageY } = e.nativeEvent;
    if (now || Math.hypot(pageX - t.x, pageY - t.y) > 8) taps.current.moved = true;
    if (now) {
      if (!t.spread) { t.spread = now; t.zoom = look.zoom; }
      const zoom = clamp((t.zoom * now) / t.spread, 0.7, 3.5);
      setLook((v) => ({ ...v, zoom }));
    } else {
      if (t.spread) { begin(e); return; } // a finger lifted: carry on turning from here
      const yaw = t.yaw + (pageX - t.x) / 140, pitch = clamp(t.pitch + (pageY - t.y) / 200, -0.7, 0.7);
      setLook((v) => ({ ...v, yaw, pitch }));
      setAngle(null);
    }
  };

  // Two quick taps: jump in to the corner, close up. Two quick taps again: back to the front, whole.
  const release = () => {
    const t = taps.current, now = Date.now();
    if (t.moved || t.fingers > 1) { t.at = 0; return; }
    if (now - t.at < 320) {
      t.at = 0;
      tap();
      if (look.zoom > 1.2) { setAngle('Front'); setLook({ ...ANGLES.Front, zoom: 1 }); }
      else { setAngle('Corner'); setLook({ ...ANGLES.Corner, zoom: 2.4 }); }
    } else t.at = now;
  };
  const goTo = (a: Angle) => { tap(); setAngle(a); setLook({ ...ANGLES[a], zoom: 1 }); };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, height: 52 }}>
        <View style={{ width: 44 }} />
        <Text weight={800} size={15} lines={1} style={{ flex: 1, textAlign: 'center' }}>{data?.art.title ?? ''}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close 3D view" onPress={() => { tap(); goBack(); }} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={26} />
        </Pressable>
      </View>

      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={begin} onResponderMove={move} onResponderRelease={release}
        accessible accessibilityLabel="3D view of the piece. Drag to turn, pinch to zoom.">
        {failed ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <Text weight={700} size={13} color="muted" align="center">The picture could not be loaded. Close this and try again.</Text>
          </View>
        ) : scene && data && box.width > 0 ? (
          <View pointerEvents="none">
            <Frame3D scene={scene} view={look} picture={data.uri} width={box.width} height={box.height} shadeColor={c.shadow} onPictureLoad={() => setPictureShown(true)} />
          </View>
        ) : null}
      </View>

      {!failed && (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 10 }}>
          <View style={{ flexDirection: 'row', backgroundColor: c.soft, borderRadius: 999, padding: 4 }}>
            {(Object.keys(ANGLES) as Angle[]).map((a) => (
              <Pressable key={a} accessibilityRole="button" accessibilityState={{ selected: angle === a }} onPress={() => goTo(a)} style={{ paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: angle === a ? c.primary : 'transparent' }}>
                <Text weight={800} size={12} color={angle === a ? 'onPrimary' : 'ink'}>{a}</Text>
              </Pressable>
            ))}
          </View>
          <Text weight={600} size={11} color="muted">{`${Number(shortIn) && longIn ? `${shortIn} × ${longIn} in · ` : ''}Drag to turn · pinch or double-tap to zoom`}</Text>
        </View>
      )}
    </View>
  );
}
