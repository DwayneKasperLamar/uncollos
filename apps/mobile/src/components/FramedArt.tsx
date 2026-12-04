import { View } from 'react-native';
import { ArtImage } from './ArtImage';
import { frameColours } from '@/lib/tokens';
import type { Artwork, FrameColour, FrameStyle } from '@/lib/types';

// A flat picture of the art in its frame. This stands in until the 3D frame (three.js) is moved into the app.
// Frame colours here are product data (the wood tones), not UI colours.
const WIDTH: Record<FrameStyle, number> = { slim: 0.025, classic: 0.05, gallery: 0.04 };

export function FramedArt({ art, colour, style, width }: { art: Artwork; colour: FrameColour; style: FrameStyle; width: number }) {
  const border = Math.max(4, Math.round(width * WIDTH[style]));
  return (
    <View style={{ width, backgroundColor: frameColours[colour], padding: border, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
      <View style={{ backgroundColor: '#F7F4EC', padding: Math.round(width * 0.06) }}>
        <ArtImage art={art} />
      </View>
    </View>
  );
}
