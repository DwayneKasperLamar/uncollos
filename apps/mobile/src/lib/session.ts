// Sign-in. The email and password go straight to Supabase (the sign-in service), never through our server.
// What comes back is a "session": a short-lived key the app shows our server to prove who is asking, and a longer one to renew it.
// It is kept in the phone's secure storage. Our server checks the key with Supabase itself; it never trusts the app's word.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { BASE_URL, GOOGLE_WEB_CLIENT_ID } from './config';

export type Session = { accessToken: string; refreshToken: string; expiresAt: number; name: string; email: string };
export type SignUpResult = { session: Session } | { confirmEmail: true };

const KEY = 'uncollos.session.v1';
// A web preview has no secure storage; phones do.
const box = Platform.OS === 'web'
  ? { get: () => AsyncStorage.getItem(KEY), set: (v: string) => AsyncStorage.setItem(KEY, v), clear: () => AsyncStorage.removeItem(KEY) }
  : { get: () => SecureStore.getItemAsync(KEY), set: (v: string) => SecureStore.setItemAsync(KEY, v), clear: () => SecureStore.deleteItemAsync(KEY) };

let current: Session | null = null;
let lost: (() => void) | null = null;

/** Called when the sign-in can no longer be renewed, so the app can go back to the welcome screen. */
export const onSessionLost = (fn: () => void) => { lost = fn; };

export async function loadSession(): Promise<Session | null> {
  try {
    const raw = await box.get();
    current = raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    current = null;
  }
  return current;
}

export async function keepSession(s: Session): Promise<void> {
  current = s;
  await box.set(JSON.stringify(s)).catch(() => {});
}

export async function endSession(): Promise<void> {
  current = null;
  await box.clear().catch(() => {});
  await forgetGoogle();
}

/** Logging out also makes the phone forget which Google account was used, so the next "Continue with Google" asks which account to use. */
async function forgetGoogle(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    await GoogleSignin.signOut();
  } catch {
    // a build without the Google module, or no Google account here: nothing to forget
  }
}

let config: { url: string; anonKey: string } | null = null;
async function supabase(): Promise<{ url: string; anonKey: string }> {
  if (config) return config;
  const res = await fetch(`${BASE_URL}/v1/auth/config`);
  if (!res.ok) throw new Error('Sign-in is unavailable right now. Try again.');
  config = (await res.json()) as { url: string; anonKey: string };
  return config;
}

type Answer = {
  access_token?: string; refresh_token?: string; expires_in?: number;
  user?: { email?: string; user_metadata?: { full_name?: string; name?: string } };
  error_code?: string; msg?: string; error_description?: string;
};

async function ask(path: string, body: object): Promise<{ ok: boolean; status: number; data: Answer }> {
  const { url, anonKey } = await supabase();
  let res: Response;
  try {
    res = await fetch(`${url}/auth/v1/${path}`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('You seem to be offline. Check your connection and try again.');
  }
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as Answer };
}

function toSession(d: Answer, fallbackName = ''): Session {
  const meta = d.user?.user_metadata;
  return {
    accessToken: d.access_token!, refreshToken: d.refresh_token!,
    expiresAt: Date.now() + (d.expires_in ?? 3600) * 1000,
    name: meta?.full_name || meta?.name || fallbackName, email: d.user?.email ?? '',
  };
}

/** The sign-in service's reasons, in plain words. */
function why(status: number, d: Answer): Error {
  if (status === 429 || d.error_code === 'over_email_send_rate_limit') return new Error('Too many tries. Wait a few minutes and try again.');
  if (d.error_code === 'email_not_confirmed') return Object.assign(new Error('This email is not confirmed yet.'), { notConfirmed: true });
  if (d.error_code === 'otp_expired' || d.error_code === 'otp_disabled') return new Error('That code is wrong or has run out. Check the newest email, or send a new code.');
  if (d.error_code === 'invalid_credentials') return new Error('That email and password do not match.');
  if (d.error_code === 'user_already_exists') return new Error('There is already an account with that email. Log in instead.');
  if (d.error_code === 'weak_password') return new Error('Choose a longer or less common password.');
  if (d.error_code === 'same_password') return new Error('Choose a password you have not used before.');
  return new Error(d.msg || d.error_description || 'Sign-in did not work. Try again.');
}

// With no server address the app runs on sample data, so there is nobody to check: any details are accepted.
const sample = (name: string, email: string): Session => ({ accessToken: 'sample', refreshToken: 'sample', expiresAt: Date.now() + 1e12, name, email });

export async function signUp(name: string, email: string, password: string): Promise<SignUpResult> {
  if (!BASE_URL) return { session: sample(name, email) };
  const { ok, status, data } = await ask('signup', { email, password, data: { full_name: name } });
  if (!ok) throw why(status, data);
  return data.access_token ? { session: toSession(data, name) } : { confirmEmail: true };
}

/** How many digits the emailed code has. It follows the Supabase setting "Email OTP Length"; change both together. */
export const CODE_LENGTH = 8;

/** True when the sign-in service said the person has not confirmed their email yet. */
export const isNotConfirmed = (e: unknown): boolean => !!e && typeof e === 'object' && 'notConfirmed' in e;

/** Checks the code from the confirm email. A right code confirms the email and logs the person in. */
export async function confirmWithCode(email: string, code: string): Promise<Session> {
  if (!BASE_URL) return sample('', email);
  const { ok, status, data } = await ask('verify', { type: 'signup', email, token: code });
  if (!ok || !data.access_token) throw why(status, data);
  return toSession(data);
}

/** Emails a fresh code. The old one stops working. The service refuses a second send within about a minute. */
export async function sendNewCode(email: string): Promise<void> {
  if (!BASE_URL) return;
  const { ok, status, data } = await ask('resend', { type: 'signup', email });
  if (!ok) throw why(status, data);
}

// The short-lived session a right recovery code gives. It is held only until the new password is saved, then it becomes the login.
let recovering: Session | null = null;

/** Checks the code from the reset email. A right code lets the person choose a new password (nothing is logged in yet). */
export async function checkResetCode(email: string, code: string): Promise<void> {
  if (!BASE_URL) { recovering = sample('', email); return; }
  const { ok, status, data } = await ask('verify', { type: 'recovery', email, token: code });
  if (!ok || !data.access_token) throw why(status, data);
  recovering = toSession(data);
}

/** Saves the new password and returns the logged-in session. Needs checkResetCode to have just succeeded. */
export async function chooseNewPassword(password: string): Promise<Session> {
  const kept = recovering;
  if (!kept) throw new Error('Your code has run out. Go back and ask for a new one.');
  if (!BASE_URL) { recovering = null; return kept; }
  const { url, anonKey } = await supabase();
  let res: Response;
  try {
    res = await fetch(`${url}/auth/v1/user`, { method: 'PUT', headers: { apikey: anonKey, Authorization: `Bearer ${kept.accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  } catch {
    throw new Error('You seem to be offline. Check your connection and try again.');
  }
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as Answer;
    throw why(res.status, d);
  }
  recovering = null;
  return kept;
}

export async function logIn(email: string, password: string): Promise<Session> {
  if (!BASE_URL) return sample('', email);
  const { ok, status, data } = await ask('token?grant_type=password', { email, password });
  if (!ok || !data.access_token) throw why(status, data);
  return toSession(data);
}

/**
 * Google on Android, the phone's own way: Google's account chooser opens over the app, Google hands back a signed token, and the sign-in service
 * (Supabase) checks that token with Google and gives us our session. Needs a build that contains the Google module; without one this answers
 * "unavailable" and the browser way below is used. null: the person closed the chooser.
 */
async function nativeGoogle(): Promise<Session | null | 'unavailable'> {
  if (Platform.OS !== 'android') return 'unavailable';
  let google: typeof import('@react-native-google-signin/google-signin');
  try {
    google = await import('@react-native-google-signin/google-signin');
  } catch {
    return 'unavailable'; // this build was made before the Google module was added
  }
  const { GoogleSignin } = google;
  let idToken: string | null | undefined;
  try {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Forget the last account first, so Google always asks which one to use (the admin account, a friend's, a new one).
    await GoogleSignin.signOut().catch(() => {});
    const answer = await GoogleSignin.signIn();
    if (answer.type !== 'success') return null;
    idToken = answer.data.idToken;
  } catch (e) {
    const code = String((e as { code?: unknown })?.code ?? '');
    if (code === 'IN_PROGRESS') return null;
    if (/DEVELOPER_ERROR|^10$/.test(code) || /DEVELOPER_ERROR/.test(String((e as Error)?.message))) {
      throw new Error('Google does not recognise this build of the app yet. It has to be added in Google Cloud with the signing fingerprint of this build.');
    }
    if (code === 'PLAY_SERVICES_NOT_AVAILABLE') throw new Error('Google Play services are missing or out of date on this phone.');
    throw new Error('Google sign-in did not work. Try again.');
  }
  if (!idToken) throw new Error('Google sign-in did not give back a token. Try again.');
  const { ok, status, data } = await ask('token?grant_type=id_token', { provider: 'google', id_token: idToken });
  if (!ok || !data.access_token) throw why(status, data);
  return toSession(data);
}

/**
 * Google, through the sign-in service: the phone opens a page of the service, which sends the person to Google and then back to the app
 * with the keys after a "#". Nothing of Google's is kept in the app. null: the person closed the page without signing in.
 */
export async function logInWithGoogle(redirectTo: string): Promise<Session | null> {
  if (!BASE_URL) return sample('', 'sample@example.com');
  const native = await nativeGoogle();
  if (native !== 'unavailable') return native;
  const { url, anonKey } = await supabase();
  const result = await WebBrowser.openAuthSessionAsync(`${url}/auth/v1/authorize?provider=google&prompt=select_account&redirect_to=${encodeURIComponent(redirectTo)}`, redirectTo);
  if (result.type !== 'success') return null;
  const [beforeHash, hash = ''] = result.url.split('#');
  const back = new URLSearchParams(hash);
  const problem = back.get('error_description') || new URLSearchParams(beforeHash.split('?')[1] ?? '').get('error_description');
  if (problem) throw new Error(problem.replace(/\+/g, ' '));
  const access = back.get('access_token'), refresh = back.get('refresh_token');
  if (!access || !refresh) throw new Error('Google sign-in did not finish. Try again.');
  let user: Answer['user'];
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${access}` } });
    user = res.ok ? ((await res.json()) as Answer['user']) : undefined;
  } catch {
    throw new Error('You seem to be offline. Check your connection and try again.');
  }
  return toSession({ access_token: access, refresh_token: refresh, expires_in: Number(back.get('expires_in')) || 3600, user });
}

/** Asks the sign-in service to email a "choose a new password" link. It answers the same whether or not the email has an account, so nobody can use it to find out who has one. */
export async function sendPasswordReset(email: string): Promise<void> {
  if (!BASE_URL) return;
  const { ok, status, data } = await ask(`recover?redirect_to=${encodeURIComponent(`${BASE_URL}/reset`)}`, { email });
  if (!ok) throw why(status, data);
}

let renewing: Promise<string | null> | null = null;

/** The key to send our server, renewed first if it is about to run out. null: not signed in (any more). */
export async function accessToken(): Promise<string | null> {
  if (!current) return null;
  if (current.expiresAt - Date.now() > 60_000) return current.accessToken;
  // One renewal at a time: the renewing key works only once.
  renewing ??= (async () => {
    const before = current!;
    const { ok, status, data } = await ask('token?grant_type=refresh_token', { refresh_token: before.refreshToken });
    if (ok && data.access_token) {
      await keepSession(toSession(data, before.name));
      return current!.accessToken;
    }
    if (status >= 400 && status < 500 && status !== 429) { await endSession(); lost?.(); return null; }
    throw new Error('Could not renew your sign-in. Try again.');
  })().finally(() => { renewing = null; });
  return renewing;
}

/** Our server said this sign-in is not valid. */
export async function rejected(): Promise<void> {
  await endSession();
  lost?.();
}
