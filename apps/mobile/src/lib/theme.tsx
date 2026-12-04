import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { darkColors, lightColors, type ColorName } from './tokens';

type Theme = { c: Record<ColorName, string>; dark: boolean };
const Ctx = createContext<Theme | null>(null);

// Follows the phone's light or dark setting. (A manual override comes with the You screen's Appearance row.)
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const value = useMemo<Theme>(() => ({ dark: scheme !== 'light', c: scheme === 'light' ? lightColors : darkColors }), [scheme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
