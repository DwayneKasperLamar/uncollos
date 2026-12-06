// The floating tab bar gets out of the way while you scroll down to look, and comes back as soon as you scroll up or reach the top.
import { useSyncExternalStore } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { Href } from 'expo-router';

let hidden = false;
let lastY = 0;
const listeners = new Set<() => void>();
const set = (next: boolean) => { if (next !== hidden) { hidden = next; listeners.forEach((l) => l()); } };

export const showNav = () => { lastY = 0; set(false); };

/** Give this to a scrolling screen's onScroll. Small jiggles are ignored. */
export function navScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
  const y = e.nativeEvent.contentOffset.y;
  if (y <= 40) set(false);
  else if (y - lastY > 12) set(true);
  else if (lastY - y > 12) set(false);
  else return;
  lastY = y;
}

export const useNavHidden = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => hidden, () => false);

/** The Art tab with one category chosen. `at` makes choosing the same one twice count. */
export const artTab = (cat: string) => ({ pathname: '/art', params: { cat, at: String(Date.now()) } }) as unknown as Href;
