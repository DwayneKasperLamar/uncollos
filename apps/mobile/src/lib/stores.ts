// A partner store's side of the app: apply, buy albums, list its goods, price what it holds, mark a copy sold. The server decides who is a
// partner and what a store may do; this file only carries the questions there. Without a server (the sample app) it answers "no store".
import { BASE_URL, signedInCall } from './http';
import type { StoreProduct } from './types';

export type StoreStatus = 'waiting' | 'partner' | 'declined';
export type StoreInfo = {
  id: string; name: string; contactName: string; phone: string; street: string; city: string; state: string; note: string; status: StoreStatus; declineReason: string;
  createdAt: string | null; email?: string | null; goods: string; photoUrl: string | null; paperworkUrl: string | null; lat: number | null; lng: number | null;
};
export type AlbumOffer = { name: string; pieces: number; covers: string[]; requested: boolean };
export type StoreSale = { id: string; album: string; pieces: number; price: number | null; status: 'requested' | 'delivered' | 'cancelled'; requestedAt: string | null; deliveredAt: string | null };
export type Holding = { id: string; title: string; imageUrl: string | null; copyNo: number; editionSize: number; price: number | null; sold: boolean; soldAt: string | null };
export type Notice = { id: string; kind: string; title: string; body: string; createdAt: string | null; read: boolean };
export type MyStore = { store: StoreInfo | null; albums: AlbumOffer[]; sales: StoreSale[]; holdings: Holding[]; products: StoreProduct[]; notices: Notice[]; unread: number; paymentsOn: boolean };
export type Application = { name: string; contactName: string; phone: string; street: string; city: string; state: string; note: string; goods: string; photoUrl: string; paperworkUrl: string; lat: number | null; lng: number | null };
export type Picked = { uri: string; name: string; type: string };
export type ProductForm = { name: string; description: string; price: number; photoUrl: string };

const NONE: MyStore = { store: null, albums: [], sales: [], holdings: [], products: [], notices: [], unread: 0, paymentsOn: false };

export const getMyStore = (): Promise<MyStore> => (BASE_URL ? signedInCall<MyStore>('GET', '/v1/me/store') : Promise.resolve(NONE));
export const applyAsStore = (a: Application) => signedInCall<MyStore>('POST', '/v1/stores', a);
export const askForAlbum = (album: string) => signedInCall<MyStore>('POST', '/v1/me/store/albums', { album });
export const priceCopy = (id: string, price: number) => signedInCall<MyStore>('PATCH', `/v1/me/store/holdings/${encodeURIComponent(id)}`, { price });
export const markCopySold = (id: string) => signedInCall<MyStore>('POST', `/v1/me/store/holdings/${encodeURIComponent(id)}/sold`);
export const setStoreLocation = (lat: number, lng: number) => signedInCall<MyStore>('POST', '/v1/me/store/location', { lat, lng });
export const readNotices = () => signedInCall<MyStore>('POST', '/v1/me/store/notices/read');
export const addProduct = (p: ProductForm) => signedInCall<MyStore>('POST', '/v1/me/store/products', p);
export const editProduct = (id: string, p: ProductForm) => signedInCall<MyStore>('PATCH', `/v1/me/store/products/${encodeURIComponent(id)}`, { ...p, edit: true });
export const showProduct = (id: string, active: boolean) => signedInCall<MyStore>('PATCH', `/v1/me/store/products/${encodeURIComponent(id)}`, { active });
export const payAlbum = (saleId: string, returnUrl: string) => signedInCall<{ payUrl: string }>('POST', `/v1/me/store/sales/${encodeURIComponent(saleId)}/pay`, { returnUrl });
export const checkAlbum = (saleId: string) => signedInCall<MyStore>('POST', `/v1/me/store/sales/${encodeURIComponent(saleId)}/check`);
export const imComing = (artworkId: string, storeId: string, name: string, copyNo: number) =>
  signedInCall<{ told: boolean }>('POST', `/v1/artworks/${encodeURIComponent(artworkId)}/stores/${encodeURIComponent(storeId)}/coming`, { name, copyNo });

/** Sends one picture (or, for paperwork, a PDF) to the server and gives back its link. */
export function uploadStoreFile(kind: 'photo' | 'paperwork' | 'product', file: Picked): Promise<{ url: string }> {
  const form = new FormData();
  form.append('kind', kind);
  form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  return signedInCall<{ url: string }>('POST', '/v1/stores/files', form);
}
