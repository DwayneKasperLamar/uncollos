import { useCallback } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Film } from '@/lib/types';

/** A film for show, at the top of Home: it plays by itself, silent, over and over, with no buttons. It is not a product, so tapping it does nothing.
 *  Its first frame (a small still from the server) holds the place while the film loads, so there is no spinner and no jump.
 *  It stops while another screen is on top and while the app is in the background. */
/** `edge`: from one side of the screen to the other. */
export function FilmBanner({ film, edge }: { film: Film; edge?: boolean }) {
  const { c } = useTheme();
  const player = useVideoPlayer(film.videoUrl, (p) => { p.loop = true; p.muted = true; p.play(); });  // silent always: nothing here ever turns sound on
  useFocusEffect(useCallback(() => { player.play(); return () => player.pause(); }, [player]));
  const ratio = Math.max(0.75, Math.min(film.ratio[0] / film.ratio[1], 2));  // wide films stay wide; a tall film is not allowed to fill the screen
  return (
    <View style={{ marginHorizontal: edge ? 0 : 16, borderRadius: edge ? 0 : radius.card, overflow: 'hidden', backgroundColor: c.soft, aspectRatio: ratio }}>
      {film.posterUrl ? <Image source={{ uri: film.posterUrl }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
      <VideoView player={player} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} accessible accessibilityLabel={`Film: ${film.title}`} style={{ flex: 1 }} />
    </View>
  );
}
