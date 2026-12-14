import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

/** Runs `refresh` when the person comes back to this screen, or back to the app while on it, so a price or a piece changed
 *  in the Atelier shows without restarting. Not on the first visit: the screen's own loading does that. */
export function useRefreshOnReturn(refresh: () => void) {
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; });
  const seen = useRef(false);
  useFocusEffect(useCallback(() => {
    if (seen.current) latest.current();
    seen.current = true;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') latest.current(); });
    return () => sub.remove();
  }, []));
}
