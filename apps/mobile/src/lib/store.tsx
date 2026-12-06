import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Address, CartLine, Recipe } from './types';

type Profile = { name: string; email: string };
type State = { signedIn: boolean; profile: Profile | null; saved: string[]; cart: CartLine[]; notificationsAsked: boolean; address: Address | null };
const EMPTY: State = { signedIn: false, profile: null, saved: [], cart: [], notificationsAsked: false, address: null };
const KEY = 'uncollos.state.v1';

type Store = State & {
  ready: boolean;
  signIn: () => void;
  signOut: () => void;
  markNotificationsAsked: () => void;
  setProfile: (p: Profile) => void;
  setAddress: (a: Address) => void;
  toggleSaved: (id: string) => void;
  addToCart: (r: Recipe) => void;
  changeQty: (index: number, delta: number) => void;
};
const Ctx = createContext<Store | null>(null);

const same = (a: Recipe, b: Recipe) =>
  a.artworkId === b.artworkId && a.sizeIndex === b.sizeIndex && a.colour === b.colour && a.style === b.style;

// Phone-side state only: who is signed in (mock until the server exists), what is saved, what is in the cart.
// The cart holds recipes, never prices. The server prices them again when you pay.
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) setState({ ...EMPTY, ...JSON.parse(raw) }); })
      .catch(() => {})
      .finally(() => { loaded.current = true; setReady(true); });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const signIn = useCallback(() => setState((s) => ({ ...s, signedIn: true })), []);
  const signOut = useCallback(() => setState({ ...EMPTY, notificationsAsked: true }), []);
  const setProfile = useCallback((profile: Profile) => setState((s) => ({ ...s, profile })), []);
  const setAddress = useCallback((address: Address) => setState((s) => ({ ...s, address })), []);
  const markNotificationsAsked = useCallback(() => setState((s) => ({ ...s, notificationsAsked: true })), []);
  const toggleSaved = useCallback((id: string) =>
    setState((s) => ({ ...s, saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id] })), []);
  const addToCart = useCallback((r: Recipe) =>
    setState((s) => {
      const i = s.cart.findIndex((l) => same(l.recipe, r));
      if (i >= 0) return { ...s, cart: s.cart.map((l, k) => (k === i ? { ...l, qty: l.qty + 1 } : l)) };
      return { ...s, cart: [...s.cart, { recipe: r, qty: 1 }] };
    }), []);
  const changeQty = useCallback((index: number, delta: number) =>
    setState((s) => ({ ...s, cart: s.cart.flatMap((l, k) => (k !== index ? [l] : l.qty + delta < 1 ? [] : [{ ...l, qty: l.qty + delta }])) })), []);

  const value = useMemo<Store>(
    () => ({ ...state, ready, signIn, signOut, markNotificationsAsked, setProfile, setAddress, toggleSaved, addToCart, changeQty }),
    [state, ready, signIn, signOut, markNotificationsAsked, setProfile, setAddress, toggleSaved, addToCart, changeQty],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}
