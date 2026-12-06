import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, View, type GestureResponderEvent } from 'react-native';
import { Asset } from 'expo-asset';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtImage } from '@/components/ArtImage';
import { Icon } from '@/components/icons';
import { Text, tap } from '@/components/ui';
import { getArtwork } from '@/lib/api';
import { startFrame, type View as Look } from '@/lib/frame3d';
import { loadFrames } from '@/lib/frames';
import { useTheme } from '@/lib/theme';
import type { Artwork, Frames } from '@/lib/types';

const ANGLES = { Front: { yaw: 0, pitch: 0 }, Corner: { yaw: -0.62, pitch: 0.16 }, Side: { yaw: -1.32, pitch: 0 } };
type Angle = keyof typeof ANGLES;
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const spread = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};
// A copy no bigger than 1024 pixels: sharp enough to zoom into, small enough for every phone's graphics memory.
const forTexture = (url: string) => (url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_limit,w_1024,h_1024,q_85,f_jpg/') : url);

/** The piece in 3D: drag to turn, pinch to zoom, or jump to Front, Corner or Side. If 3D cannot run, the flat picture shows instead. */
export default function View3D() {
  const { id, colour, style, longIn, shortIn } = useLocalSearchParams<{ id: string; colour?: string; style?: string; longIn?: string; shortIn?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const [data, setData] = useState<{ art: Artwork; frames: Frames; picture: Asset; width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [angle, setAngle] = useState<Angle | null>('Corner');
  const look = useRef<Look>({ ...ANGLES.Corner, zoom: 1 });
  const draw = useRef<((view: Look) => void) | null>(null);
  const frame = useRef(0);
  const touch = useRef({ x: 0, y: 0, yaw: 0, pitch: 0, spread: 0, zoom: 1 });

  const redraw = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => draw.current?.(look.current));
  };

  useEffect(() => {
    let live = true;
    (async () => {
      const [art, frames] = await Promise.all([getArtwork(id), loadFrames()]);
      if (!art?.imageUrl) throw new Error('no picture');
      const picture = await Asset.fromURI(forTexture(art.imageUrl)).downloadAsync();
      // The picture's own pixels give its true shape; the shape on file is only the nearest one it is sold in.
      const { width, height } = await Image.getSize(picture.localUri ?? picture.uri).catch(() => ({ width: art.ratio[0], height: art.ratio[1] }));
      if (live) setData({ art, frames, picture, width, height });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; cancelAnimationFrame(frame.current); draw.current = null; };
  }, [id]);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    if (!data?.picture.localUri) return;
    try {
      const { art, frames, picture, width, height } = data;
      const wood = frames.colours.find((x) => x.key === colour) ?? frames.colours[0];
      draw.current = startFrame(gl, {
        ratio: width / height,
        longCm: (Number(longIn) || 20) * 2.54,
        shortCm: Number(shortIn) ? Number(shortIn) * 2.54 : undefined,
        frame: art.framed ? null : { style: style ?? 'classic', hex: wood?.hex ?? '#1B1B1D' },
        background: c.bg,
      }, { localUri: picture.localUri!, width, height });
      redraw();
    } catch {
      setFailed(true);
    }
  };

  // One finger turns the piece, two fingers zoom. `touch` remembers where the gesture began.
  const begin = (e: GestureResponderEvent) => {
    touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, yaw: look.current.yaw, pitch: look.current.pitch, spread: spread(e), zoom: look.current.zoom };
  };
  const move = (e: GestureResponderEvent) => {
    const t = touch.current, now = spread(e), { pageX, pageY } = e.nativeEvent;
    if (now) {
      if (!t.spread) { t.spread = now; t.zoom = look.current.zoom; }
      look.current = { ...look.current, zoom: clamp((t.zoom * now) / t.spread, 0.7, 3.5) };
    } else {
      if (t.spread) begin(e); // a finger lifted: carry on turning from here
      const s = touch.current;
      look.current = { ...look.current, yaw: clamp(s.yaw + (pageX - s.x) / 140, -1.45, 1.45), pitch: clamp(s.pitch + (pageY - s.y) / 200, -0.7, 0.7) };
      setAngle(null);
    }
    redraw();
  };

  const goTo = (a: Angle) => { tap(); setAngle(a); look.current = { ...ANGLES[a], zoom: 1 }; redraw(); };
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

      {failed ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
          {data ? <View style={{ width: '100%' }}><ArtImage art={data.art} /></View> : null}
          <Text weight={700} size={13} color="muted" align="center">3D could not start on this phone. Close this to see the picture.</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={begin} onResponderMove={move} accessible accessibilityLabel="3D view of the piece. Drag to turn, pinch to zoom.">
          {data ? <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} /> : null}
        </View>
      )}

      {!failed && (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 10 }}>
          <View style={{ flexDirection: 'row', backgroundColor: c.soft, borderRadius: 999, padding: 4 }}>
            {(Object.keys(ANGLES) as Angle[]).map((a) => (
              <Pressable key={a} accessibilityRole="button" accessibilityState={{ selected: angle === a }} onPress={() => goTo(a)} style={{ paddingHorizontal: 18, paddingVertical: 9, borderRadius: 999, backgroundColor: angle === a ? c.primary : 'transparent' }}>
                <Text weight={800} size={12} color={angle === a ? 'onPrimary' : 'ink'}>{a}</Text>
              </Pressable>
            ))}
          </View>
          <Text weight={600} size={11} color="muted">{`${Number(shortIn) && longIn ? `${shortIn} × ${longIn} in · ` : ''}Drag to turn · pinch to zoom`}</Text>
        </View>
      )}
    </View>
  );
}
