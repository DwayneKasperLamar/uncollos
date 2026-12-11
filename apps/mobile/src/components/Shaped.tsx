import { useEffect, useState } from 'react';
import { View, type ViewStyle } from 'react-native';
import { Image, type ImageLoadEventData } from 'expo-image';
import { ArtImage } from './ArtImage';
import { Text } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork } from '@/lib/types';

// Pictures in their own true shape, with no box around them. A trimmed picture's shape is only known once it has arrived,
// so it is learnt then and remembered by address (which also keeps a recycled list cell right).
const shapes = new Map<string, number>();

type ShapedProps = { uri: string; guess: number; label?: string; size: (ratio: number) => ViewStyle; onShape?: (ratio: number) => void };

export function Shaped({ uri, guess, label, size, onShape }: ShapedProps) {
  const { c } = useTheme();
  const [, redraw] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const ratio = shapes.get(uri) ?? guess;
  useEffect(() => { onShape?.(ratio); }, [ratio, onShape]);
  const learn = (e: ImageLoadEventData) => {
    const { width, height } = e.source;
    if (width && height && !shapes.has(uri)) shapes.set(uri, width / height);
    if (Math.abs((shapes.get(uri) ?? guess) - ratio) > 0.001) redraw((n) => n + 1);
    setShown(uri);
  };
  return (
    <View style={[size(ratio), { borderRadius: radius.card, overflow: 'hidden', backgroundColor: shown === uri ? 'transparent' : c.soft }]}>
      <Image source={{ uri }} onLoad={learn} contentFit="contain" transition={220} cachePolicy="memory-disk" recyclingKey={uri} accessibilityLabel={label} style={{ flex: 1 }} />
    </View>
  );
}

/** What a card shows for a piece: a framed picture with its blank margin trimmed off, or the art on its own. */
function pictureOf(art: Artwork, plain?: boolean): { uri?: string; guess: number } {
  const own = art.ratio[0] / art.ratio[1];
  if (plain && art.plainUrl) return { uri: art.plainThumbUrl ?? art.plainUrl, guess: art.plainRatio ? art.plainRatio[0] / art.plainRatio[1] : own };
  if (art.framed && art.trimmedUrl) return { uri: art.trimmedUrl, guess: 0.8 };
  return { uri: art.thumbUrl ?? art.imageUrl, guess: own };
}

/** "AI generated", on a sample picture made by AI. Over a picture (bottom left), or `inline` under a title. */
export function AiTag({ inline }: { inline?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: inline ? c.soft : c.scrim, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }, inline ? { marginTop: 6 } : { position: 'absolute', left: 7, bottom: 7 }]}>
      <Text weight={800} size={9} color={inline ? 'ink' : 'scrimInk'}>AI generated</Text>
    </View>
  );
}

/** A piece's picture: as wide as its column, or (with `height`) as wide as it needs to be, which `onWidth` is told. */
export function ArtPicture({ art, plain, height, onWidth }: { art: Artwork; plain?: boolean; height?: number; onWidth?: (w: number) => void }) {
  const { c } = useTheme();
  const { uri, guess } = pictureOf(art, plain);
  const [shape, setShape] = useState<number | null>(null);
  const width = height ? Math.round(Math.max(110, Math.min(height * (shape ?? guess), 260))) : undefined;
  useEffect(() => { if (width) onWidth?.(width); }, [width, onWidth]);
  const size = (ratio: number): ViewStyle => (height ? { height, width } : { width: '100%', aspectRatio: ratio });
  if (!uri) {
    // the sample pictures drawn on the phone (no server)
    return <View style={[size(guess), { borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }]}><ArtImage art={art} fill />{art.aiMade ? <AiTag /> : null}</View>;
  }
  return (
    <View style={width ? { width } : undefined}>
      <Shaped uri={uri} guess={guess} label={art.title} size={size} onShape={setShape} />
      {art.aiMade ? <AiTag /> : null}
    </View>
  );
}
