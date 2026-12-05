// Asks the Uncollos server (services/api) the same questions the mock answers. The server decides what art
// exists and what it costs; this file only carries the question there and the answer back.
// Failures THROW (so a screen can say "You are offline"); "not found" is a normal answer (null or empty).
import type { Artwork, Example, Quote, Recipe } from './types';

// Read exactly like this: Expo only swaps in values written as process.env.EXPO_PUBLIC_NAME.
export const BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

const TIMEOUT_MS = 15000;

async function call(path: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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

export const listArtworks = (category?: string) =>
  getJson<Artwork[]>(`/v1/artworks${category && category !== 'All' ? `?category=${encodeURIComponent(category)}` : ''}`);

export async function searchArtworks(query: string): Promise<Artwork[]> {
  const q = query.trim();
  if (!q) return [];
  return getJson<Artwork[]>(`/v1/artworks/search?q=${encodeURIComponent(q)}`);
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
    body: JSON.stringify({ artworkId: r.artworkId, sizeIndex: r.sizeIndex, colour: r.colour, style: r.style, depth3d: r.depth3d }),
  });
  if (res.status === 404 || res.status === 422) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Quote;
}
