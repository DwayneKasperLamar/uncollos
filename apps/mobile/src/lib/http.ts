// Asks the Uncollos server (services/api) the same questions the mock answers. The server decides what art
// exists and what it costs; this file only carries the question there and the answer back.
// Failures THROW (so a screen can say "You are offline"); "not found" is a normal answer (null or empty).
import { BASE_URL } from './config';
import { lastPosition, type Coords } from './location';
import { accessToken, rejected } from './session';
import type { Address, Album, AppEvent, Artwork, CartLine, CheckoutQuote, Example, Feed, Film, Frames, Furniture, MyCopy, Order, Page, Quote, Recipe, ShippingArea, StartedOrder, StoreHolding, StoreProduct } from './types';

export { BASE_URL };

const TIMEOUT_MS = 15000;

/** A refusal from the server, with its own words for it. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function call(path: string, init?: RequestInit, timeout = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(`${BASE_URL}${path}`, { ...init, signal: controller.signal, headers: { Accept: 'application/json', ...(init?.headers ?? {}) } });
  } finally {
    clearTimeout(timer);
  }
}

async function getJson<T>(path: string): Promise<T> {
  const res = await call(path);
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as T;
}

export const listCategories = () => getJson<string[]>('/v1/categories');

/** A page is a few pictures, not the whole shop: the server says (X-Next-Offset) where the next page starts, and says nothing on the last one. */
export const PAGE_SIZE = 24;

async function getPage<T>(path: string): Promise<Page<T>> {
  const res = await call(path);
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  const next = Number(res.headers.get('X-Next-Offset'));
  return { items: (await res.json()) as T[], next: res.headers.get('X-Next-Offset') !== null && Number.isFinite(next) ? next : null };
}

export const listArtworks = (category?: string, offset = 0, limit = PAGE_SIZE) =>
  getPage<Artwork>(`/v1/artworks?limit=${limit}&offset=${offset}${category && category !== 'All' ? `&category=${encodeURIComponent(category)}` : ''}`);

export async function searchArtworks(query: string, offset = 0): Promise<Page<Artwork>> {
  const q = query.trim();
  if (!q) return { items: [], next: null };
  return getPage<Artwork>(`/v1/artworks/search?q=${encodeURIComponent(q)}&limit=${PAGE_SIZE}&offset=${offset}`);
}

export const getFrames = () => getJson<Frames>('/v1/frames');

/** An old server without delivery areas answers 404, which means there are none to show. */
export async function getShipping(): Promise<ShippingArea[]> {
  const res = await call('/v1/shipping');
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as ShippingArea[];
}

/** Films that are switched on, newest first. An old server without films answers 404, which means none. */
export async function listFilms(): Promise<Film[]> {
  const res = await call('/v1/videos');
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Film[];
}

/** What is happening, soonest first. An old server without events answers 404, which means none. */
export async function listEvents(): Promise<AppEvent[]> {
  const res = await call('/v1/events');
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as AppEvent[];
}

export async function getEvent(id: string): Promise<AppEvent | null> {
  const res = await call(`/v1/events/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as AppEvent;
}

export async function getArtwork(id: string): Promise<Artwork | null> {
  const res = await call(`/v1/artworks/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Artwork;
}

/** Mock-up pictures for the "In a room" collection. An old server without them answers 404, which means none. */
export async function listExamples(): Promise<Example[]> {
  const res = await call('/v1/examples');
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Example[];
}

export async function getExample(id: string): Promise<Example | null> {
  const res = await call(`/v1/examples/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Example;
}

export const listSimilar = (id: string) => getJson<Artwork[]>(`/v1/artworks/${encodeURIComponent(id)}/similar`);

/** The price of one choice. null when the piece or that choice no longer exists (for example an old cart line). */
export async function quote(r: Recipe): Promise<Quote | null> {
  const res = await call('/v1/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artworkId: r.artworkId, sizeIndex: r.sizeIndex, colour: r.colour, style: r.style, noFrame: !!r.noFrame, widthIn: r.widthIn, heightIn: r.heightIn }),
  });
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Quote;
}

const detailOf = (data: unknown, otherwise: string) => {
  const detail = (data as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' ? detail : otherwise;
};

/** The whole cart priced by the server, delivery included. `problem`: why it cannot be bought as it stands.
 * null: an older server that cannot do this yet. */
export async function checkoutQuote(lines: CartLine[], state: string): Promise<CheckoutQuote | { problem: string } | null> {
  const res = await call('/v1/checkout/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: lines.map((l) => ({ ...l.recipe, qty: l.qty })), state: state || null }),
  });
  if (res.status === 404) return null;
  if (res.status === 422) return { problem: detailOf(await res.json().catch(() => null), 'Something in your cart can no longer be bought.') };
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as CheckoutQuote;
}

// looks=10: this app draws all ten Home looks (older apps are sent the nearest of the first four).
export const getFeed = () => getJson<Feed>('/v1/feed?looks=10');
export const listAlbums = () => getJson<Album[]>('/v1/albums');
export const listFurniture = () => getJson<Furniture[]>('/v1/furniture');

export async function getFurniture(id: string): Promise<Furniture | null> {
  const res = await call(`/v1/furniture/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Furniture;
}

/** A question only the signed-in person may ask. A `body` makes it a POST. */
async function mine<T>(path: string, body?: object): Promise<T> {
  const token = await accessToken();
  if (!token) throw new ApiError('Log in again.', 401);
  let res: Response;
  try {
    res = await call(path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }, 30000);
  } catch {
    throw new ApiError('You seem to be offline. Check your connection and try again.', 0);
  }
  if (res.status === 401) { await rejected(); throw new ApiError('Log in again.', 401); }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(detailOf(data, 'Something went wrong. Try again.'), res.status);
  return data as T;
}

export const listOrders = () => mine<Order[]>('/v1/orders');

/** The limited pieces this person owns, so a piece they already have is not offered to them again. */
/** Partner stores that hold this exact piece (no sign-in needed). The buyer's state and city only decide the order and which are near. */
export const getStoresFor = (id: string, state: string, city: string, here?: Coords | null) =>
  getJson<StoreHolding[]>(`/v1/artworks/${encodeURIComponent(id)}/stores?state=${encodeURIComponent(state)}&city=${encodeURIComponent(city)}${here ? `&lat=${here.lat}&lng=${here.lng}` : ''}`);

/** What partner stores list to sell, the nearest first. */
export const getStoreProducts = (state: string, city: string, here?: Coords | null) =>
  getJson<StoreProduct[]>(`/v1/store-products?state=${encodeURIComponent(state)}&city=${encodeURIComponent(city)}${here ? `&lat=${here.lat}&lng=${here.lng}` : ''}`);

export const getMyCopies = () => mine<MyCopy[]>('/v1/me/copies');

/** The order as it stands now. For one that is not paid, the server first asks Paystack: the phone's word is not enough. */
export const checkOrder = (id: string) => mine<Order>(`/v1/orders/${encodeURIComponent(id)}/check`, {});

export const placeOrder = (lines: CartLine[], address: Address, expectedTotal: number, returnUrl: string) =>
  mine<StartedOrder>('/v1/orders', { items: lines.map((l) => ({ ...l.recipe, qty: l.qty })), address, expectedTotal, returnUrl, ...(lastPosition() ?? {}) });

export const payAgain = (id: string, returnUrl: string) => mine<StartedOrder>(`/v1/orders/${encodeURIComponent(id)}/pay`, { returnUrl });

/**
 * A question for staff (the Atelier). The server answers 404 to anyone who is not staff and 403 to an admin who asks for something
 * only a super admin may do; both come back as an ApiError with the server's own words.
 */
export async function staffCall<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: object | FormData): Promise<T> {
  const token = await accessToken();
  if (!token) throw new ApiError('Log in again.', 401);
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await call(path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? (form ? (body as FormData) : JSON.stringify(body)) : undefined,
    }, form ? 120000 : 30000);
  } catch {
    throw new ApiError('You seem to be offline. Check your connection and try again.', 0);
  }
  if (res.status === 401) { await rejected(); throw new ApiError('Log in again.', 401); }
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(detailOf(data, 'Something went wrong. Try again.'), res.status);
  return data as T;
}

/** The same signed-in question for a partner store's own pages (it needs PATCH, which `mine` does not do). */
export const signedInCall = staffCall;
