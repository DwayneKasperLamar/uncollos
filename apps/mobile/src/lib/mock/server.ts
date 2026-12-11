// STANDS IN FOR THE SERVER. Delete this folder when the Python service answers these same questions.
// Everything the real server decides (what art exists, what it costs, what is in stock) is decided here
// and returned as plain data, so the screens are written the way they will work against the real thing.
import type { Address, Album, AppEvent, Artwork, Example, Feed, Film, FrameColour, FrameStyle, Frames, Furniture, MyCopy, Order, Page, Quote, Recipe, ShippingArea, StartedOrder, CartLine, CheckoutQuote } from '../types';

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

// Sample sizes in inches. The real server holds the sizes and prices Dwayne sets in the Atelier.
const SIZES: Record<string, [number, number][]> = {
  '2:3': [[12, 18], [16, 24], [24, 36]], '3:4': [[12, 16], [18, 24], [24, 32]], '1:1': [[12, 12], [16, 16], [24, 24]],
  '4:3': [[16, 12], [24, 18], [32, 24]], '4:5': [[12, 15], [16, 20], [24, 30]],
};

// Sample prices in naira: a flat price per square inch, plus a small extra for the frame style and colour.
const STYLE_EXTRA: Record<FrameStyle, number> = { slim: 2000, classic: 5000, gallery: 8000 };
const COLOUR_EXTRA: Record<FrameColour, number> = { black: 0, white: 0, gold: 3000, grey: 0 };
const r100 = (n: number) => Math.round(n / 100) * 100;

function sizesFor(s: Seed): [number, number][] {
  return SIZES[`${s.ratio[0]}:${s.ratio[1]}`];
}

function price(size: [number, number], style: FrameStyle, colour: FrameColour): Quote {
  const lines = [{ label: `Picture, ${size[0]} × ${size[1]} in`, amount: r100(size[0] * size[1] * 110) }];
  if (STYLE_EXTRA[style]) lines.push({ label: `Frame: ${style}`, amount: STYLE_EXTRA[style] });
  if (COLOUR_EXTRA[colour]) lines.push({ label: `Colour: ${colour}`, amount: COLOUR_EXTRA[colour] });
  return { sizeIn: size, lines, total: lines.reduce((a, l) => a + l.amount, 0), readyInDays: null };
}

function toArtwork(s: Seed): Artwork {
  const sizes = sizesFor(s);
  return { ...s, creatorName: '[Creator name]', sizes, fromPrice: price(sizes[0], 'slim', 'black').total };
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

export const PAGE_SIZE = 24;

/** Same shape as the real server: a page and where the next one starts (null on the last). */
function paged(list: Seed[], offset: number, limit: number): Page<Artwork> {
  const end = offset + limit;
  return { items: list.slice(offset, end).map(toArtwork), next: end < list.length ? end : null };
}

export async function listArtworks(category?: string, offset = 0, limit = PAGE_SIZE): Promise<Page<Artwork>> {
  return wait(paged(SEEDS.filter((s) => !category || category === 'All' || s.category === category), offset, limit));
}

export async function getFrames(): Promise<Frames> {
  return wait({
    colours: [{ key: 'black', label: 'Black', hex: '#1B1B1D' }, { key: 'white', label: 'White', hex: '#ECE8E0' }, { key: 'gold', label: 'Gold', hex: '#C9A24B' }, { key: 'grey', label: 'Grey', hex: '#8E9196' }],
    styles: [{ key: 'slim', label: 'Slim' }, { key: 'classic', label: 'Classic' }, { key: 'gallery', label: 'Gallery' }],
  });
}

export async function getShipping(): Promise<ShippingArea[]> {
  return wait([
    { id: 'ph', name: 'Port Harcourt and Rivers State', howLong: 'Same day or within 24 hours', fee: 1000 },
    { id: 'ng', name: 'Rest of Nigeria', howLong: 'About 14 days', fee: 2500 },
  ]);
}

// One sample event so the Home screen can be seen offline. The real server holds the events Dwayne adds in the Atelier.
const SAMPLE_EVENT: AppEvent = {
  id: 'e1', title: '[Event name]', venue: '[Venue]', city: 'Port Harcourt', startsAt: new Date(Date.now() + 5 * 86400000).toISOString(),
  about: '[A few lines about the event.]', coverColour: '#7A4858', fromPrice: 5000,
  tickets: [{ id: 't1', name: 'General', price: 5000, left: 40 }, { id: 't2', name: 'VIP', price: 20000, left: 0 }],
};

export async function listFilms(): Promise<Film[]> {
  return wait([]);  // no films in the mock
}

export async function listEvents(): Promise<AppEvent[]> {
  return wait([SAMPLE_EVENT]);
}

export async function getEvent(id: string): Promise<AppEvent | null> {
  return wait(id === SAMPLE_EVENT.id ? SAMPLE_EVENT : null);
}

export async function getArtwork(id: string): Promise<Artwork | null> {
  const found = SEEDS.find((s) => s.id === id);
  return wait(found ? toArtwork(found) : null);
}

export async function searchArtworks(query: string, offset = 0): Promise<Page<Artwork>> {
  const q = query.trim().toLowerCase();
  if (!q) return wait({ items: [], next: null });
  return wait(paged(SEEDS.filter((s) => [s.title, s.category, ...s.tags].some((t) => t.toLowerCase().includes(q))), offset, PAGE_SIZE));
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
  return wait(price(size, r.style, r.colour), 90);
}

export async function checkoutQuote(lines: CartLine[], state: string): Promise<CheckoutQuote | { problem: string } | null> {
  const quotes = await Promise.all(lines.map((l) => quote(l.recipe)));
  if (quotes.some((q) => !q)) return { problem: 'Something in your cart can no longer be bought.' };
  const itemsTotal = quotes.reduce((sum, q, i) => sum + q!.total * lines[i].qty, 0);
  const areas = await getShipping();
  const delivery = state ? (state === 'Rivers' ? areas[0] : areas[1]) : null;
  return { itemsTotal, delivery, total: delivery ? itemsTotal + delivery.fee : null, paymentsOn: false };
}

export async function listAlbums(): Promise<Album[]> {
  return wait(CATEGORIES.map((name) => ({ name, count: SEEDS.filter((s) => s.category === name).length, covers: [], isNew: false })));
}

export async function getFeed(): Promise<Feed> {
  return { albums: await listAlbums(), art: SEEDS.slice(0, 8).map(toArtwork), furniture: [], events: [SAMPLE_EVENT] };
}

// The sample server sells no furniture and takes no orders.
export async function listFurniture(): Promise<Furniture[]> {
  return wait([]);
}

export async function getFurniture(_id: string): Promise<Furniture | null> {
  return wait(null);
}

export async function listOrders(): Promise<Order[]> {
  return wait([]);
}

export async function getMyCopies(): Promise<MyCopy[]> {
  return wait([]);
}

const NO_ORDERS = 'Ordering needs the real server.';

export async function checkOrder(_id: string): Promise<Order> {
  throw new Error(NO_ORDERS);
}

export async function placeOrder(_lines: CartLine[], _address: Address, _expectedTotal: number, _returnUrl: string): Promise<StartedOrder> {
  throw new Error(NO_ORDERS);
}

export async function payAgain(_id: string, _returnUrl: string): Promise<StartedOrder> {
  throw new Error(NO_ORDERS);
}
