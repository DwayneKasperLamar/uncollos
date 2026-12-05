import { View } from 'react-native';
import { ArtImage } from './ArtImage';
import { useFrames } from '@/lib/frames';
import type { Artwork, FrameColour, FrameStyle } from '@/lib/types';

// A flat picture of the art in its frame. This stands in until the 3D frame (three.js) is moved into the app.
// Frame colours are product data that the server offers (Atelier > Frames), not UI colours.
const WIDTH: Record<string, number> = { slim: 0.025, classic: 0.05, gallery: 0.04 };
const UNKNOWN_COLOUR = '#8E9196'; // shown only until the colour list arrives

export function FramedArt({ art, colour, style, width }: { art: Artwork; colour: FrameColour; style: FrameStyle; width: number }) {
  const frames = useFrames();
  const hex = frames?.colours.find((k) => k.key === colour)?.hex ?? UNKNOWN_COLOUR;
  const border = Math.max(4, Math.round(width * (WIDTH[style] ?? 0.04)));
  return (
    <View style={{ width, backgroundColor: hex, padding: border, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
      <View style={{ backgroundColor: '#F7F4EC', padding: Math.round(width * 0.06) }}>
        <ArtImage art={art} />
      </View>
    </View>
  );
}
