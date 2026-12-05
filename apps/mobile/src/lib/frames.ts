// Frame colours, styles and delivery areas come from the server (the Atelier decides them). They change rarely, so each is asked
// for once and kept for the rest of the session; a screen that needs them reads them here instead of asking again.
import { useEffect, useState } from 'react';
import { getFrames, getShipping } from './api';
import type { Frames, ShippingArea } from './types';

let framesAsk: Promise<Frames> | null = null;
let shippingAsk: Promise<ShippingArea[]> | null = null;

export function loadFrames(): Promise<Frames> {
  framesAsk ??= getFrames().catch((e) => { framesAsk = null; throw e; }); // a failed ask is forgotten, so the next screen tries again
  return framesAsk;
}

export function loadShipping(): Promise<ShippingArea[]> {
  shippingAsk ??= getShipping().catch((e) => { shippingAsk = null; throw e; });
  return shippingAsk;
}

/** The frame list, or null until it arrives (or while the server cannot be reached). */
export function useFrames(): Frames | null {
  const [frames, setFrames] = useState<Frames | null>(null);
  useEffect(() => { let live = true; loadFrames().then((f) => { if (live) setFrames(f); }).catch(() => {}); return () => { live = false; }; }, []);
  return frames;
}

/** The delivery areas that are switched on. Empty until they arrive, and when there are none. */
export function useShipping(): ShippingArea[] {
  const [areas, setAreas] = useState<ShippingArea[]>([]);
  useEffect(() => { let live = true; loadShipping().then((a) => { if (live) setAreas(a); }).catch(() => {}); return () => { live = false; }; }, []);
  return areas;
}

/** "Port Harcourt and Rivers State: ₦1,000, same day or within 24 hours" */
export const deliveryLine = (a: ShippingArea, money: (n: number) => string) => `${a.name}: ${money(a.fee)}, ${a.howLong.charAt(0).toLowerCase()}${a.howLong.slice(1)}`;
