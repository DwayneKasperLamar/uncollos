// Colour tokens. Screens never write a colour: they ask useTheme() for one of these names.
// Plain black and white and flat. The yellow of the logo is the main accent; other colours only where an approved drawing shows them.
export type ColorName =
  | 'bg' | 'ink' | 'muted' | 'line' | 'card' | 'soft' | 'hero'
  | 'primary' | 'onPrimary' | 'accent' | 'good' | 'bad' | 'off'
  | 'nav' | 'navInk' | 'over' | 'overInk' | 'artInk' | 'shadow'
  | 'glass' | 'glassLine' | 'glassAccent' | 'glassAccentLine' | 'paper' | 'scrim' | 'scrimInk'
  | 'navGlass' | 'navGlassLine'
  | 'popYellow' | 'popBlue' | 'popOrange' | 'popLilac' | 'popGreen' | 'popCoral' | 'popCream' | 'popInk' | 'gridLine'
  | 'wallGreen' | 'nightRoom' | 'festiveRed';

export const darkColors: Record<ColorName, string> = {
  bg: '#0B0B0C', ink: '#F5F5F5', muted: '#9B9BA1', line: '#2A2A2E', card: '#151517', soft: '#1D1D20', hero: '#151517',
  primary: '#FFFFFF', onPrimary: '#0B0B0C', accent: '#FFC107', good: '#5FCB9A', bad: '#FF8C8C', off: '#5A5A60',
  nav: 'rgba(44,44,48,0.62)', navInk: '#FFFFFF', over: 'rgba(11,11,12,0.55)', overInk: '#F5F5F5', artInk: '#0B0B0C', shadow: '#000000',
  // Glass buttons: see-through, a thin edge. The yellow one is the main action.
  glass: 'rgba(255,255,255,0.14)', glassLine: 'rgba(255,255,255,0.26)', glassAccent: 'rgba(255,193,7,0.34)', glassAccentLine: 'rgba(255,193,7,0.75)',
  paper: '#FFFFFF', // the paper a print is made on: white in both themes
  scrim: 'rgba(11,11,12,0.62)', scrimInk: '#FFFFFF', // a dark label written on a picture: reads on any art, in both themes
  // The floating menu: frosted glass the art shows through (drawing 2026-12-25).
  navGlass: 'rgba(30,30,34,0.42)', navGlassLine: 'rgba(255,255,255,0.20)',
  // Flat colour folders and cards (Memes packs, Home's Cards and Mosaic looks; drawing 2026-12-25). Dark ink on all of them.
  popYellow: '#FFC83D', popBlue: '#3D8BF2', popOrange: '#FF9F1C', popLilac: '#CDB8EC', popGreen: '#4CCB8A', popCoral: '#F2645A', popCream: '#F6EBC8', popInk: '#111113',
  gridLine: 'rgba(255,255,255,0.05)', // the faint squared paper behind the meme folders
  // Home looks from the drawing of 2026-12-26: the painted gallery wall, the dark room at night, December red. Same in both themes.
  wallGreen: '#2F5D50', nightRoom: '#0C0C0E', festiveRed: '#B3261E',
};

export const lightColors: Record<ColorName, string> = {
  bg: '#F7F7F5', ink: '#0B0B0C', muted: '#6B6B70', line: '#E1E1DD', card: '#FFFFFF', soft: '#EDEDEA', hero: '#ECECE8',
  primary: '#0B0B0C', onPrimary: '#FFFFFF', accent: '#FFC107', good: '#17704C', bad: '#A8261D', off: '#9A9AA0',
  nav: 'rgba(11,11,12,0.86)', navInk: '#FFFFFF', over: 'rgba(255,255,255,0.7)', overInk: '#0B0B0C', artInk: '#0B0B0C', shadow: '#000000',
  glass: 'rgba(0,0,0,0.07)', glassLine: 'rgba(0,0,0,0.16)', glassAccent: 'rgba(255,193,7,0.38)', glassAccentLine: 'rgba(214,152,0,0.85)',
  paper: '#FFFFFF',
  scrim: 'rgba(11,11,12,0.62)', scrimInk: '#FFFFFF',
  navGlass: 'rgba(255,255,255,0.55)', navGlassLine: 'rgba(0,0,0,0.10)',
  // Flat colour folders and cards (Memes packs, Home's Cards and Mosaic looks; drawing 2026-12-25). Dark ink on all of them.
  popYellow: '#FFC83D', popBlue: '#3D8BF2', popOrange: '#FF9F1C', popLilac: '#CDB8EC', popGreen: '#4CCB8A', popCoral: '#F2645A', popCream: '#F6EBC8', popInk: '#111113',
  gridLine: 'rgba(0,0,0,0.05)', // the faint squared paper behind the meme folders
  // Home looks from the drawing of 2026-12-26: the painted gallery wall, the dark room at night, December red. Same in both themes.
  wallGreen: '#2F5D50', nightRoom: '#0C0C0E', festiveRed: '#B3261E',
};

export const radius = { card: 14, field: 16, pill: 999, sheet: 26 } as const;

