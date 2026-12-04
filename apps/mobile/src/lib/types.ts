// The shapes the server will send. The app only asks and shows; it never works out a price or a stock level.
export type ArtKind = 'sun' | 'arches' | 'contours' | 'blocks' | 'waves' | 'dots' | 'leaves' | 'horizon' | 'moons' | 'grid';

export type Artwork = {
  id: string;
  title: string;
  category: string;
  tags: string[];
  /** Width and height ratio, e.g. [3, 4]. */
  ratio: [number, number];
  /** Where the picture is. While the server is a mock, `art` describes a picture drawn on the phone. */
  imageUrl?: string;
  art?: { kind: ArtKind; palette: string[]; seed: number };
  creatorName: string;
  /** The smallest price, already worked out by the server. */
  fromPrice: number;
  /** Sizes this piece can be made in, in cm. */
  sizes: [number, number][];
};

export type FrameColour = 'oak' | 'walnut' | 'black' | 'white';
export type FrameStyle = 'slim' | 'classic' | 'gallery';

/** One choice of size, frame and print. The server prices it and checks it can be made. */
export type Recipe = { artworkId: string; sizeIndex: number; colour: FrameColour; style: FrameStyle; depth3d: boolean };

export type Quote = {
  printCm: [number, number];
  withFrameCm: [number, number];
  lines: { label: string; amount: number }[];
  total: number;
  readyInDays: number | null;
};

export type CartLine = { recipe: Recipe; qty: number };
