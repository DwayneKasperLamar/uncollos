import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { forgetPhone } from './push';
import { endSession, keepSession, loadSession, onSessionLost, type Session } from './session';
import type { Address, CartLine, Order, Recipe } from './types';

type Profile = { name: string; email: string };
/** An order sent to Paystack and not yet known to be paid: what was in it, so those things leave the cart once the money arrives.
 * `key` describes cart, address and total, so pressing Pay again for the same thing reuses the order. */
type Pending = { orderId: string; key: string; lines: CartLine[] };
type State = { signedIn: boolean; profile: Profile | null; saved: string[]; cart: CartLine[]; notificationsAsked: boolean; address: Address | null; pending: Pending | null; lastOrder: string | null };
const EMPTY: State = { signedIn: false, profile: null, saved: [], cart: [], notificationsAsked: false, address: null, pending: null, lastOrder: null };
const KEY = 'uncollos.state.v1';

type Store = State & {
  ready: boolean;
  /** Keeps a new sign-in aside while one more screen is shown (the notifications question). */
  holdSession: (s: Session) => void;
  /** Enters the app with this sign-in, or with the one kept aside. */
  signIn: (s?: Session) => void;
  signOut: () => void;
  markNotificationsAsked: () => void;
  setProfile: (p: Profile) => void;
  setAddress: (a: Address) => void;
  toggleSaved: (id: string) => void;
  addToCart: (r: Recipe) => void;
  changeQty: (index: number, delta: number) => void;
  /** An order is about to be paid for. */
  startOrder: (orderId: string, key: string) => void;
  /** Tell the store how an order stands: a paid one takes its things out of the cart. */
  settleOrder: (order: Order) => void;
};
const Ctx = createContext<Store | null>(null);

const same = (a: Recipe, b: Recipe) =>
  a.artworkId === b.artworkId && a.furnitureId === b.furnitureId && a.sizeIndex === b.sizeIndex && a.colour === b.colour && a.style === b.style
  && !!a.noFrame === !!b.noFrame && a.widthIn === b.widthIn && a.heightIn === b.heightIn;

// Phone-side state only: who is signed in, what is saved, what is in the cart. The sign-in itself is in secure storage (./session).
// The cart holds recipes, never prices. The server prices them again when you pay.
export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY).catch(() => null), loadSession()])
      .then(([raw, session]) => {
        const kept: State = raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
        setState({ ...kept, signedIn: !!session });
      })
      .catch(() => {})
      .finally(() => { loaded.current = true; setReady(true); });
    // The sign-in ran out: back to the welcome screen, keeping the cart for when the same person logs in again.
    onSessionLost(() => setState((s) => ({ ...s, signedIn: false })));
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const held = useRef<Session | null>(null);
  const holdSession = useCallback((s: Session) => { held.current = s; }, []);
  const signIn = useCallback((given?: Session) => {
    const session = given ?? held.current;
    if (!session) return;
    held.current = null;
    void keepSession(session);
    setState((s) => {
      // Someone else on this phone starts with their own cart and saved art, never the last person's.
      const other = !!s.profile?.email && s.profile.email.toLowerCase() !== session.email.toLowerCase();
      const base = other ? { ...EMPTY, notificationsAsked: s.notificationsAsked } : s;
      return { ...base, signedIn: true, profile: { name: session.name || base.profile?.name || session.email.split('@')[0], email: session.email } };
    });
  }, []);
  const signOut = useCallback(() => { void forgetPhone().finally(endSession); setState({ ...EMPTY, notificationsAsked: true }); }, []);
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

  const startOrder = useCallback((orderId: string, key: string) =>
    setState((s) => ({ ...s, lastOrder: orderId, pending: s.pending?.orderId === orderId ? s.pending : { orderId, key, lines: s.cart } })), []);
  const settleOrder = useCallback((order: Order) =>
    setState((s) => {
      const p = s.pending;
      if (!p || p.orderId !== order.id || order.status === 'waiting') return s;
      if (order.status === 'cancelled') return { ...s, pending: null };
      // Only what was ordered leaves the cart: anything added since stays.
      const cart = s.cart.flatMap((l) => {
        const left = l.qty - p.lines.filter((x) => same(x.recipe, l.recipe)).reduce((n, x) => n + x.qty, 0);
        return left > 0 ? [{ ...l, qty: left }] : [];
      });
      return { ...s, pending: null, cart };
    }), []);

  const value = useMemo<Store>(
    () => ({ ...state, ready, holdSession, signIn, signOut, markNotificationsAsked, setProfile, setAddress, toggleSaved, addToCart, changeQty, startOrder, settleOrder }),
    [state, ready, holdSession, signIn, signOut, markNotificationsAsked, setProfile, setAddress, toggleSaved, addToCart, changeQty, startOrder, settleOrder],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}
