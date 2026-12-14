import { useEffect, useState } from 'react';
import { getArtwork, getFurniture, quote } from './api';
import { useStore } from './store';
import { useRefreshOnReturn } from './useRefreshOnReturn';
import type { Artwork, Furniture, Quote } from './types';

/** `unit` is the server's price for one. */
export type CartDetail = { qty: number; index: number; unit: number } & ({ kind: 'art'; art: Artwork; quote: Quote } | { kind: 'furniture'; piece: Furniture });

// For each cart line, asks the server for the piece and the price. The cart itself stores only recipes.
export function useCartDetails() {
  const { cart } = useStore();
  const [rows, setRows] = useState<CartDetail[]>([]);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(cart);
  const [visit, setVisit] = useState(0); // coming back prices the cart again, quietly
  useRefreshOnReturn(() => setVisit((v) => v + 1));

  useEffect(() => {
    let live = true;
    Promise.all(cart.map(async (l, index): Promise<CartDetail | null> => {
      if (l.recipe.furnitureId) {
        const piece = await getFurniture(l.recipe.furnitureId);
        return piece ? { kind: 'furniture', piece, unit: piece.price, qty: l.qty, index } : null;
      }
      const [art, q] = await Promise.all([getArtwork(l.recipe.artworkId), quote(l.recipe)]);
      return art && q ? { kind: 'art', art, quote: q, unit: q.total, qty: l.qty, index } : null;
    }))
      .then((r) => { if (live) { setRows(r.filter((x): x is CartDetail => !!x)); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setDoneKey(key); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, visit]);

  const loading = doneKey !== key;
  const items = rows.reduce((a, r) => a + r.unit * r.qty, 0);
  return { rows, loading, failed, items };
}
