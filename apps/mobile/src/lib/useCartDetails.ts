import { useEffect, useState } from 'react';
import { getArtwork, quote } from './api';
import { useStore } from './store';
import type { Artwork, Quote } from './types';

export type CartDetail = { art: Artwork; quote: Quote; qty: number; index: number };

// For each cart line, asks the server for the artwork and the price. The cart itself stores only recipes.
export function useCartDetails() {
  const { cart } = useStore();
  const [rows, setRows] = useState<CartDetail[]>([]);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = JSON.stringify(cart);

  useEffect(() => {
    let live = true;
    Promise.all(cart.map(async (l, index) => {
      const [art, q] = await Promise.all([getArtwork(l.recipe.artworkId), quote(l.recipe)]);
      return art && q ? ({ art, quote: q, qty: l.qty, index } as CartDetail) : null;
    }))
      .then((r) => { if (live) { setRows(r.filter((x): x is CartDetail => !!x)); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setDoneKey(key); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loading = doneKey !== key;
  const items = rows.reduce((a, r) => a + r.quote.total * r.qty, 0);
  return { rows, loading, failed, items };
}
