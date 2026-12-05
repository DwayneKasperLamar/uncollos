// STANDS IN FOR THE SERVER. Delete this folder when the Python service answers these same questions.
// Everything the real server decides (what art exists, what it costs, what is in stock) is decided here
// and returned as plain data, so the screens are written the way they will work against the real thing.
import type { Artwork, Example, FrameColour, FrameStyle, Quote, Recipe } from '../types';

const CATEGORIES = ['Abstract', 'Landscape', 'Geometric', 'Nature', 'Minimal', 'Pattern'];

type Seed = Omit<Artwork, 'fromPrice' | 'sizes' | 'creatorName'>;
const SEEDS: Seed[] = [
  { id: '1', title: 'Harmattan Sun', category: 'Landscape', tags: ['sunset', 'warm', 'hills'], ratio: [3, 4], art: { kind: 'sun', seed: 3, palette: ['#E9B872', '#F4E3C1', '#B5523B', '#7A3B2E', '#3A2A2E'] } },
  { id: '2', title: 'Terracotta Arches', category: 'Minimal', tags: ['arches', 'earth tones'], ratio: [2, 3], art: { kind: 'arches', seed: 5, palette: ['#F0E8DA', '#C4572F', '#E0A43A', '#6F8A6A', '#2E3B4E'] } },
  { id: '3', title: 'Contours No. 4', category: 'Abstract', tags: ['lines', 'map'], ratio: [1, 1], art: { kind: 'contours', seed: 9, palette: ['#EFE6D6', '#B5523B', '#2A2A30'] } },
  { id: '4', title: 'Block Party', category: 'Geometric', tags: ['bauhaus', 'bold'], ratio: [3, 4], art: { kind: 'blocks', seed: 12, palette: ['#F2EBDD', '#D94F30', '#F2B134', '#2F5D8A', '#1D1D1F'] } },
  { id: '5', title: 'Low Tide', category: 'Landscape', tags: ['sea', 'calm'], ratio: [4, 3], art: { kind: 'waves', seed: 7, palette: ['#F3EEE3', '#BFD5D1', '#7FB0AE', '#3F7F86', '#1F4C5A'] } },
  { id: '6', title: 'Dots in Motion', category: 'Pattern', tags: ['dots', 'black'], ratio: [2, 3], art: { kind: 'dots', seed: 2, palette: ['#14181F', '#F2B134', '#E4572E'] } },
  { id: '7', title: 'Fern Study', category: 'Nature', tags: ['plants', 'green'], ratio: [4, 5], art: { kind: 'leaves', seed: 14, palette: ['#E8EDE0', '#4F7A57', '#7FA578', '#2F5238', '#3B3A32'] } },
  { id: '8', title: 'Red Horizon', category: 'Minimal', tags: ['circle', 'red'], ratio: [3, 4], art: { kind: 'horizon', seed: 4, palette: ['#EFE9DF', '#C8392B', '#1D1D1F', '#8F8A80'] } },
  { id: '9', title: 'Two Moons', category: 'Abstract', tags: ['night', 'moon'], ratio: [2, 3], art: { kind: 'moons', seed: 6, palette: ['#1D2A44', '#F2E7C9', '#D9A441', '#F7F3E8'] } },
  { id: '10', title: 'Ankara Grid', category: 'Pattern', tags: ['plaid', 'textile'], ratio: [1, 1], art: { kind: 'grid', seed: 21, palette: ['#F2E4C8', '#C94F2D', '#1F4E79', '#E3A72F'] } },
  { id: '11', title: 'Palm Shadow', category: 'Nature', tags: ['palm', 'warm'], ratio: [2, 3], art: { kind: 'leaves', seed: 8, palette: ['#F1D9B6', '#2F6B4B', '#1E4A35', '#C5894A', '#2B2A24'] } },
  { id: '12', title: 'Evening Lines', category: 'Landscape', tags: ['dusk', 'purple'], ratio: [4, 3], art: { kind: 'sun', seed: 11, palette: ['#2A2F4F', '#F29E5B', '#7B4B6B', '#4C3A66', '#1F1B3A'] } },
  { id: '13', title: 'Half and Half', category: 'Geometric', tags: ['shapes', 'bold'], ratio: [2, 3], art: { kind: 'blocks', seed: 30, palette: ['#EDE6D9', '#1F1F22', '#E4572E', '#F2C14E', '#3E7CB1'] } },
  { id: '14', title: 'Sunday Stripes', category: 'Pattern', tags: ['waves', 'bold'], ratio: [3, 4], art: { kind: 'waves', seed: 17, palette: ['#F6EBD5', '#E4572E', '#F2B134', '#2F6F9F', '#1E2A3A'] } },
];

const SIZES: Record<string, [number, number][]> = {
  '2:3': [[30, 45], [40, 60], [60, 90]], '3:4': [[30, 40], [45, 60], [60, 80]], '1:1': [[30, 30], [50, 50], [70, 70]],
  '4:3': [[40, 30], [60, 45], [80, 60]], '4:5': [[40, 50], [60, 75], [80, 100]],
};

// Price rates in naira. Sample figures until the workshop sends the real ones.
const FRAME_PER_METRE: Record<FrameStyle, number> = { slim: 12000, classic: 18000, gallery: 22000 };
const FRAME_WIDTH_CM: Record<FrameStyle, number> = { slim: 2, classic: 4, gallery: 3 };
const COLOUR_MULT: Record<FrameColour, number> = { oak: 1, walnut: 1.25, black: 1, white: 1 };
const MAT_CM = 4;
const r100 = (n: number) => Math.round(n / 100) * 100;

function sizesFor(s: Seed): [number, number][] {
  return SIZES[`${s.ratio[0]}:${s.ratio[1]}`];
}

function price(sizeCm: [number, number], style: FrameStyle, colour: FrameColour, depth3d: boolean): Quote {
  const [pw, ph] = sizeCm;
  const gw = pw + 2 * MAT_CM, gh = ph + 2 * MAT_CM, mw = FRAME_WIDTH_CM[style];
  const ow = (gw - 1 + 2 * mw) / 100, oh = (gh - 1 + 2 * mw) / 100;
  const lines = [
    { label: 'Print', amount: r100((pw * ph) / 10000 * 30000) },
    { label: 'Mat', amount: r100((gw * gh) / 10000 * 12000) },
    { label: 'Frame', amount: r100(2 * (ow + oh) * FRAME_PER_METRE[style] * COLOUR_MULT[colour]) },
    { label: 'Glass', amount: r100((gw * gh) / 10000 * 15000) },
    ...(depth3d ? [{ label: '3D depth', amount: r100((pw * ph) / 10000 * 20000) }] : []),
  ];
  return {
    printCm: sizeCm,
    withFrameCm: [Math.round(ow * 1000) / 10, Math.round(oh * 1000) / 10],
    lines,
    total: lines.reduce((a, l) => a + l.amount, 0),
    readyInDays: null, // the workshop has not said yet; the screen shows a bracket until it does
  };
}

function toArtwork(s: Seed): Artwork {
  const sizes = sizesFor(s);
  return { ...s, creatorName: '[Creator name]', sizes, fromPrice: price(sizes[0], 'classic', 'oak', false).total };
}

const wait = <T,>(v: T, ms = 160) => new Promise<T>((res) => setTimeout(() => res(v), ms));

// The sample server has no mock-up pictures; the "In a room" chip appears only when the real server has some.
export async function listExamples(): Promise<Example[]> {
  return wait([]);
}

export async function getExample(_id: string): Promise<Example | null> {
  return wait(null);
}

export async function listCategories(): Promise<string[]> {
  return wait(CATEGORIES);
}

export async function listArtworks(category?: string): Promise<Artwork[]> {
  return wait(SEEDS.filter((s) => !category || category === 'All' || s.category === category).map(toArtwork));
}

export async function getArtwork(id: string): Promise<Artwork | null> {
  const found = SEEDS.find((s) => s.id === id);
  return wait(found ? toArtwork(found) : null);
}

export async function searchArtworks(query: string): Promise<Artwork[]> {
  const q = query.trim().toLowerCase();
  if (!q) return wait([]);
  return wait(SEEDS.filter((s) => [s.title, s.category, ...s.tags].some((t) => t.toLowerCase().includes(q))).map(toArtwork));
}

/** Similar art: same category or a shared tag first, then the rest. */
export async function listSimilar(id: string): Promise<Artwork[]> {
  const me = SEEDS.find((s) => s.id === id);
  if (!me) return wait([]);
  const same: Seed[] = [], other: Seed[] = [];
  SEEDS.forEach((s) => {
    if (s.id === id) return;
    (s.category === me.category || s.tags.some((t) => me.tags.includes(t)) ? same : other).push(s);
  });
  return wait([...same, ...other].slice(0, 6).map(toArtwork));
}

export async function quote(r: Recipe): Promise<Quote | null> {
  const s = SEEDS.find((x) => x.id === r.artworkId);
  if (!s) return wait(null);
  const size = sizesFor(s)[r.sizeIndex] ?? sizesFor(s)[0];
  return wait(price(size, r.style, r.colour, r.depth3d), 90);
}
