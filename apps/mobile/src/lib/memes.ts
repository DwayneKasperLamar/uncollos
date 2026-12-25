// Memes: the shop, buying with Google Play's own payment, and saving or sharing what you bought.
// The server decides what exists, what it costs and whether a payment is real; this file only asks it and shows the answer.
//
// Google Play payment, saving to the gallery and sharing a file are NATIVE pieces that only builds from runtime 6 have. Older builds get
// this same JavaScript as an update, so each native piece is looked up first and, when missing, the screens say "Update the app".
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { BASE_URL, staffCall as signedIn } from './http';

export type Meme = { id: string; title: string; category: string; price: number; productId: string; previewUrl: string; ratio: [number, number]; owned: boolean };
export type MemePack = { id: string; title: string; price: number; productId: string; count: number; singlesTotal: number; covers: string[]; memeIds: string[]; owned: boolean };
export type MemeShop = { ready: boolean; buying: boolean; memes: Meme[]; packs: MemePack[]; categories: string[] };
export type PackDetail = MemePack & { memes: Meme[] };
export type Kind = 'meme' | 'pack';

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as T;
}

const EMPTY: MemeShop = { ready: false, buying: false, memes: [], packs: [], categories: [] };
/** An old server without memes answers 404: no memes yet. */
export async function getMemeShop(): Promise<MemeShop> {
  if (!BASE_URL) return EMPTY;
  const res = await fetch(`${BASE_URL}/v1/memes`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return EMPTY;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as MemeShop;
}
export const getMemePack = (id: string) => getJson<PackDetail>(`/v1/memes/packs/${encodeURIComponent(id)}`);
export const getMyMemes = () => signedIn<Meme[]>('GET', '/v1/me/memes');
const getFile = (id: string) => signedIn<{ url: string; fileName: string }>('GET', `/v1/me/memes/${encodeURIComponent(id)}/file`);
const getLabel = () => signedIn<{ account: string }>('GET', '/v1/me/memes/label');
const countPurchase = (kind: Kind, itemId: string, productId: string, purchaseToken: string) =>
  signedIn<{ memeIds: string[]; already: boolean }>('POST', '/v1/me/memes/purchase', { kind, itemId, productId, purchaseToken });

// ---------------- the native pieces ----------------
type Iap = typeof import('expo-iap');
let iapModule: Iap | null | undefined;
function iap(): Iap | null {
  if (iapModule === undefined) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the build has it (see the top of this file)
    iapModule = Platform.OS === 'android' && requireOptionalNativeModule('ExpoIap') ? (require('expo-iap') as Iap) : null;
  }
  return iapModule;
}
/** Can this build pay with Google Play? False on builds before runtime 6, and on iPhone until Apple's payment is added. */
export const canPay = () => iap() !== null;
/** Can this build save to the gallery and share a file? False on builds before runtime 6. */
export const canSave = () => !!(requireOptionalNativeModule('FileSystem') && requireOptionalNativeModule('ExpoMediaLibraryNext') && requireOptionalNativeModule('ExpoSharing'));

let connected = false;
async function connect(lib: Iap) {
  if (!connected) {
    await lib.initConnection();
    connected = true;
  }
}

/** The words for a refusal from Google or the server, in plain language. */
function why(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') return (e as { message: string }).message;
  return 'Something went wrong. Try again.';
}

export class Cancelled extends Error {}

/**
 * Pay for one meme or one pack with Google Play, then have the server check the payment with Google and hand over the memes.
 * Resolves with the meme ids now yours. Rejects with Cancelled when the person closes Google's sheet.
 */
export async function buy(kind: Kind, itemId: string, productId: string): Promise<string[]> {
  const lib = iap();
  if (!lib) throw new Error('Update the app from Google Play to buy memes.');
  await connect(lib);
  const products = await lib.fetchProducts({ skus: [productId], type: 'in-app' });
  if (!products || !products.length) throw new Error('This price is not set up in Google Play yet. Try again later.');
  const { account } = await getLabel();
  const item = `${kind}:${itemId}`;
  return new Promise<string[]>((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => { if (done) return; done = true; ok.remove(); bad.remove(); fn(); };
    const ok = lib.purchaseUpdatedListener(async (p) => {
      if (p.productId !== productId) return;
      const token = p.purchaseToken;
      if (!token) return;
      if (p.purchaseState === 'pending') {
        finish(() => reject(new Error('Google is waiting for your payment. The meme is yours as soon as it arrives: open Memes again later.')));
        return;
      }
      try {
        const got = await countPurchase(kind, itemId, productId, token);
        await lib.finishTransaction({ purchase: p, isConsumable: true }).catch(() => {});
        finish(() => resolve(got.memeIds));
      } catch (e) {
        finish(() => reject(new Error(why(e))));
      }
    });
    const bad = lib.purchaseErrorListener((e) => {
      finish(() => reject(e.code === 'user-cancelled' ? new Cancelled('Cancelled') : new Error(e.message || 'Google Play could not take the payment.')));
    });
    lib.requestPurchase({ type: 'in-app', request: { google: { skus: [productId], obfuscatedAccountId: account, obfuscatedProfileId: item } } })
      .catch((e: unknown) => finish(() => reject(new Error(why(e)))));
  });
}

/**
 * A payment Google took but the app never finished (the phone died, no signal): send it to the server again.
 * Runs quietly when Memes opens. Returns true when anything new became yours.
 */
export async function settleUnfinished(): Promise<boolean> {
  const lib = iap();
  if (!lib || !BASE_URL) return false;
  try {
    await connect(lib);
    const open = await lib.getAvailablePurchases();
    let got = false;
    for (const p of open) {
      const label = 'obfuscatedProfileIdAndroid' in p ? p.obfuscatedProfileIdAndroid : null;
      const [kind, itemId] = (label ?? '').split(':');
      if (!p.purchaseToken || !p.productId.startsWith('meme_') || (kind !== 'meme' && kind !== 'pack') || !itemId || p.purchaseState !== 'purchased') continue;
      try {
        const r = await countPurchase(kind, itemId, p.productId, p.purchaseToken);
        await lib.finishTransaction({ purchase: p, isConsumable: true }).catch(() => {});
        got = got || !r.already;
      } catch { /* the server could not count it now; Google keeps it and we try again next time */ }
    }
    return got;
  } catch {
    return false;
  }
}

// ---------------- saving and sharing ----------------
async function download(id: string) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the build has it (see the top of this file)
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const { url, fileName } = await getFile(id);
  const target = new File(Paths.cache, fileName);
  if (target.exists) target.delete();
  return File.downloadFileAsync(url, target);
}

/** Saves bought memes into the phone's gallery, in an album called Uncollos. No permission to read your photos is ever asked. */
export async function saveToPhone(ids: string[]): Promise<void> {
  if (!canSave()) throw new Error('Update the app from Google Play to save memes.');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the build has it (see the top of this file)
  const ML = require('expo-media-library') as typeof import('expo-media-library');
  if (Platform.OS === 'android' && Number(Platform.Version) < 29) {
    const p = await ML.requestPermissionsAsync(true);
    if (!p.granted) throw new Error('Allow Uncollos to save pictures, then try again.');
  }
  for (const id of ids) {
    const file = await download(id);
    await ML.Asset.create(file.uri);
  }
}

/** Opens the phone's share sheet (WhatsApp, Instagram, Files …) with one bought meme. */
export async function shareMeme(id: string): Promise<void> {
  if (!canSave()) throw new Error('Update the app from Google Play to share memes.');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the build has it (see the top of this file)
  const Sharing = require('expo-sharing') as typeof import('expo-sharing');
  const file = await download(id);
  await Sharing.shareAsync(file.uri, { dialogTitle: 'Share this meme' });
}

// The last shop and the memes you own, kept while the app is open so a meme's page opens at once from the grid.
let shopKept: MemeShop | null = null;
let ownedKept = new Set<string>();
export const keptShop = () => shopKept;
export const keepShop = (s: MemeShop) => { shopKept = s; };
export const ownedNow = () => ownedKept;
export const keepOwned = (ids: Iterable<string>) => { ownedKept = new Set([...ownedKept, ...ids]); };
export async function loadOwned(): Promise<Set<string>> {
  if (!BASE_URL) return ownedKept;
  const mine = await getMyMemes().catch(() => null);
  if (mine) ownedKept = new Set(mine.map((m) => m.id));
  return ownedKept;
}
