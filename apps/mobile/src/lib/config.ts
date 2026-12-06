// The server's address. Read exactly like this: Expo only swaps in values written as process.env.EXPO_PUBLIC_NAME.
export const BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
