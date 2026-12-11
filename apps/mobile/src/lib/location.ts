// Where this phone is, only when the person lets us, and only to find partner stores near them. Asked when they tap, never behind their back.
// Needs the build that contains the location module; on an older build every call answers null and the app falls back to the saved delivery state.
export type Coords = { lat: number; lng: number };

let last: Coords | null = null;

/** The last position this session found, if any. Cheap; asks nobody. */
export const lastPosition = () => last;

/** Asks for permission if needed, then the current position. null: refused, switched off, or this build has no location. */
export async function findMe(): Promise<Coords | null> {
  let Location: typeof import('expo-location');
  try {
    Location = await import('expo-location');
  } catch {
    return null;
  }
  try {
    const ask = await Location.requestForegroundPermissionsAsync();
    if (!ask.granted) return null;
    const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    last = { lat: here.coords.latitude, lng: here.coords.longitude };
    return last;
  } catch {
    return null;
  }
}
