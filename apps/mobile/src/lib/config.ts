// The server's address. Read exactly like this: Expo only swaps in values written as process.env.EXPO_PUBLIC_NAME.
export const BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');

// The Google "Web application" client. Not a secret (its ID is in every Google sign-in page). The native sign-in asks Google for a token meant for it,
// and Supabase, which holds that client's secret, checks the token. The Android client (package name + signing fingerprint) is what lets this app ask.
export const GOOGLE_WEB_CLIENT_ID = '1038456195548-1be8vp9vmup4vs2huqacafnbl6g8asm0.apps.googleusercontent.com';
