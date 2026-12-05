// Colour tokens. Screens never write a colour: they ask useTheme() for one of these names.
// Plain black and white, flat, no gradients. The yellow of the logo is the only accent.
export type ColorName =
  | 'bg' | 'ink' | 'muted' | 'line' | 'card' | 'soft' | 'hero'
  | 'primary' | 'onPrimary' | 'accent' | 'good' | 'bad' | 'off'
  | 'nav' | 'navInk' | 'over' | 'overInk' | 'shadow'
  | 'glass' | 'glassLine' | 'glassAccent' | 'glassAccentLine';

export const darkColors: Record<ColorName, string> = {
  bg: '#0B0B0C', ink: '#F5F5F5', muted: '#9B9BA1', line: '#2A2A2E', card: '#151517', soft: '#1D1D20', hero: '#151517',
  primary: '#FFFFFF', onPrimary: '#0B0B0C', accent: '#FFC107', good: '#5FCB9A', bad: '#FF8C8C', off: '#5A5A60',
  nav: 'rgba(44,44,48,0.62)', navInk: '#FFFFFF', over: 'rgba(11,11,12,0.55)', overInk: '#F5F5F5', shadow: '#000000',
  // Glass buttons: see-through, a thin edge. The yellow one is the main action.
  glass: 'rgba(255,255,255,0.14)', glassLine: 'rgba(255,255,255,0.26)', glassAccent: 'rgba(255,193,7,0.34)', glassAccentLine: 'rgba(255,193,7,0.75)',
};

export const lightColors: Record<ColorName, string> = {
  bg: '#F7F7F5', ink: '#0B0B0C', muted: '#6B6B70', line: '#E1E1DD', card: '#FFFFFF', soft: '#EDEDEA', hero: '#ECECE8',
  primary: '#0B0B0C', onPrimary: '#FFFFFF', accent: '#FFC107', good: '#17704C', bad: '#A8261D', off: '#9A9AA0',
  nav: 'rgba(11,11,12,0.86)', navInk: '#FFFFFF', over: 'rgba(255,255,255,0.7)', overInk: '#0B0B0C', shadow: '#000000',
  glass: 'rgba(0,0,0,0.07)', glassLine: 'rgba(0,0,0,0.16)', glassAccent: 'rgba(255,193,7,0.38)', glassAccentLine: 'rgba(214,152,0,0.85)',
};

export const radius = { card: 14, field: 16, pill: 999, sheet: 26 } as const;

// Frame colours are product data, not UI colours: the shop shows exactly these wood tones.
export const frameColours: Record<string, string> = { oak: '#B98A52', walnut: '#5A3B27', black: '#1B1B1D', white: '#ECE8E0' };
