import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { darkColors, lightColors, type ColorName } from './tokens';

export type Appearance = 'system' | 'light' | 'dark';
type Theme = { c: Record<ColorName, string>; dark: boolean; appearance: Appearance; setAppearance: (a: Appearance) => void };
const Ctx = createContext<Theme | null>(null);
const KEY = 'uncollos.appearance.v1';

// Follows the phone's light or dark setting unless the buyer chose one on the You screen (Appearance).
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>('system');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => { if (v === 'system' || v === 'light' || v === 'dark') setAppearanceState(v); })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const setAppearance = useCallback((a: Appearance) => {
    setAppearanceState(a);
    AsyncStorage.setItem(KEY, a).catch(() => {});
  }, []);

  const dark = appearance === 'system' ? system !== 'light' : appearance === 'dark';
  const value = useMemo<Theme>(() => ({ dark, c: dark ? darkColors : lightColors, appearance, setAppearance }), [dark, appearance, setAppearance]);
  // Wait for the saved choice, or someone who picked dark on a light phone would see a flash of light first.
  // (The splash screen is still showing at this point.)
  if (!loaded) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
