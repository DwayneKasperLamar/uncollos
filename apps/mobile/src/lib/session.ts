// Sign-in. The email and password go straight to Supabase (the sign-in service), never through our server.
// What comes back is a "session": a short-lived key the app shows our server to prove who is asking, and a longer one to renew it.
// It is kept in the phone's secure storage. Our server checks the key with Supabase itself; it never trusts the app's word.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { BASE_URL } from './config';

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
  if (d.error_code === 'email_not_confirmed') return new Error('Confirm your email first: tap the link we sent you, then log in.');
  if (d.error_code === 'invalid_credentials') return new Error('That email and password do not match.');
  if (d.error_code === 'user_already_exists') return new Error('There is already an account with that email. Log in instead.');
  if (d.error_code === 'weak_password') return new Error('Choose a longer or less common password.');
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

export async function logIn(email: string, password: string): Promise<Session> {
  if (!BASE_URL) return sample('', email);
  const { ok, status, data } = await ask('token?grant_type=password', { email, password });
  if (!ok || !data.access_token) throw why(status, data);
  return toSession(data);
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
