// Accepting the Terms of Use and Sale and the Privacy notice, before anything else in the app.
// The acceptance is kept on the phone (so the gate works before anyone signs in) and then told to the server, which keeps who
// accepted which version and when. Raise TERMS_VERSION, here AND in services/api/app/creators.py, whenever the Terms change in a way
// that matters: everyone is then asked to accept again.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL, signedInCall } from './http';

export const TERMS_VERSION = 1;
export const TERMS_URL = 'https://uncollos.site/terms';
export const PRIVACY_URL = 'https://uncollos.site/privacy';
const KEY = 'uncollos.terms.accepted';

/** The version this phone accepted, or 0 for none. */
export async function acceptedVersion(): Promise<number> {
  try { return Number(await AsyncStorage.getItem(KEY)) || 0; } catch { return 0; }
}

export const keepAcceptance = (version: number) => AsyncStorage.setItem(KEY, String(version)).catch(() => {});

/** Tells the server this signed-in person accepted. Saying it twice is harmless. */
export const tellServer = (version: number) => (BASE_URL ? signedInCall<{ version: number }>('POST', '/v1/me/terms', { version }) : Promise.resolve({ version }));
