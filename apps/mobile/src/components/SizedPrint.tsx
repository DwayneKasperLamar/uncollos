import { View } from 'react-native';
import { ArtImage } from './ArtImage';
import { useFrames } from '@/lib/frames';
import { useTheme } from '@/lib/theme';
import type { Artwork } from '@/lib/types';

// A flat preview of what is made at the chosen size: the paper (or the frame around it) takes the SIZE's shape, the art is
// always whole, and white paper fills whatever the art does not. Frame colours are product data from the server, not UI colours.
const WIDTH: Record<string, number> = { slim: 0.03, classic: 0.06, gallery: 0.045 };

type Props = {
  art: Artwork;
  /** Width and height of the chosen size, in inches. */
  sizeIn: [number, number];
  /** null: no frame. */
  frame: { colour: string; style: string } | null;
  maxWidth: number;
  maxHeight: number;
};

export function SizedPrint({ art, sizeIn, frame, maxWidth, maxHeight }: Props) {
  const { c } = useTheme();
  const frames = useFrames();
  const shape = sizeIn[0] / sizeIn[1];
  const width = Math.round(Math.min(maxWidth, maxHeight * shape));
  const height = Math.round(width / shape);
  const short = Math.min(width, height);
  const wood = frame ? (frames?.colours.find((k) => k.key === frame.colour) ?? frames?.colours.find((k) => k.key === 'black') ?? frames?.colours[0]) : null;
  const border = frame ? Math.max(3, Math.round(short * (WIDTH[frame.style] ?? 0.045))) : 0;
  const plain = art.plainUrl ?? art.imageUrl;
  return (
    <View style={{ width, height, padding: border, backgroundColor: wood?.hex ?? c.paper, borderWidth: 1, borderColor: c.glassLine, shadowColor: c.shadow, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 8 }, elevation: 8 }}>
      <View style={{ flex: 1, backgroundColor: c.paper, padding: frame ? Math.round(short * 0.04) : 0 }}>
        <View style={{ flex: 1 }}>
          <ArtImage art={{ art: art.art, imageUrl: plain, thumbUrl: art.plainThumbUrl ?? art.thumbUrl, ratio: art.plainRatio ?? art.ratio, title: art.title }} fill small={width < 200} />
        </View>
      </View>
    </View>
  );
}
