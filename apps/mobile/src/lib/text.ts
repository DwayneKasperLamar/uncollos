/** Text that is only a placeholder in [brackets] (for example a creator not yet named) counts as nothing: the app shows nothing rather than the brackets. */
export const real = (s?: string | null): boolean => !!s && !/^\s*\[.*\]\s*$/.test(s);
