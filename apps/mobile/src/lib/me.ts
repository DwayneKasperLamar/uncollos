// The signed-in person's own things: saved addresses, notifications, certificates, tickets, a rider's delivery and leaving.
// The server decides all of it; these only carry the question there and the answer back.
import { BASE_URL, staffCall as signedIn } from './http';
import type { Address } from './types';

export type SavedAddress = Address & { id: string; label: string; isMain: boolean };
export type AddressDraft = Omit<SavedAddress, 'id'>;
export const listAddresses = () => signedIn<SavedAddress[]>('GET', '/v1/me/addresses');
export const addAddress = (a: AddressDraft) => signedIn<SavedAddress[]>('POST', '/v1/me/addresses', a);
export const changeAddress = (id: string, a: AddressDraft) => signedIn<SavedAddress[]>('PUT', `/v1/me/addresses/${encodeURIComponent(id)}`, a);
export const removeAddress = (id: string) => signedIn<SavedAddress[]>('DELETE', `/v1/me/addresses/${encodeURIComponent(id)}`);

export type Notice = { id: string; kind: string; title: string; body: string; orderId: string | null; createdAt: string | null; read: boolean };
export type Inbox = { unread: number; notices: Notice[] };
export const getInbox = () => signedIn<Inbox>('GET', '/v1/me/notifications');
export const markInboxRead = () => signedIn<null>('POST', '/v1/me/notifications/read');

export type Certificate = {
  kind: 'copy' | 'print' | 'void'; title: string; artist: string; imageUrl: string | null; madeOn: string | null; editionSize: number | null;
  copyNo: number | null; soldOn: string | null; owner: string | null; storeName: string | null; storeCity: string | null;
};
/** No sign-in needed: the long code on the sticker is the key. null: not one of ours. */
export async function getCertificate(code: string): Promise<Certificate | null> {
  const res = await fetch(`${BASE_URL}/v1/certificates/${encodeURIComponent(code)}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Server answered ${res.status}`);
  return (await res.json()) as Certificate;
}

export type MyCertificate = { artworkId: string; copyNo: number; url: string; showOwner: boolean };
export const getMyCertificate = (artworkId: string) => signedIn<MyCertificate>('GET', `/v1/me/copies/${encodeURIComponent(artworkId)}/certificate`);
export const setShowOwner = (artworkId: string, showOwner: boolean) => signedIn<MyCertificate>('PUT', `/v1/me/copies/${encodeURIComponent(artworkId)}/certificate`, { showOwner });

export type BuyerDelivery = { status: string; riderFirstName: string | null; vehicle: string | null; plate: string | null; deliveryCode: string | null };
export const getDelivery = (orderId: string) => signedIn<BuyerDelivery>('GET', `/v1/orders/${encodeURIComponent(orderId)}/delivery`);

export type TicketOrder = {
  id: string; eventId: string | null; eventTitle: string; ticketName: string; venue: string; city: string; startsAt: string;
  qty: number; total: number; status: 'waiting' | 'paid' | 'refund' | 'cancelled'; codes: string[];
};
export const buyTickets = (ticketId: string, qty: number, expectedTotal: number, returnUrl: string) =>
  signedIn<{ order: TicketOrder; payUrl: string | null }>('POST', '/v1/tickets', { ticketId, qty, expectedTotal, returnUrl });
export const getMyTickets = () => signedIn<TicketOrder[]>('GET', '/v1/me/tickets');
export const checkTickets = (orderId: string) => signedIn<TicketOrder>('POST', `/v1/me/tickets/${encodeURIComponent(orderId)}/check`);

export const deleteAccount = () => signedIn<null>('POST', '/v1/me/delete', { confirm: 'DELETE' });
