// Paying and looking at orders: the few things several screens share.
import * as Linking from 'expo-linking';
import type { Href, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { Order } from './types';

/** Where Paystack's page sends the buyer back to: app/paid.tsx. */
export const returnLink = () => Linking.createURL('paid');

/** Opens Paystack's page over the app and waits until the person is back, however they got back. */
export async function openPayment(payUrl: string, back = returnLink()): Promise<void> {
  await WebBrowser.openAuthSessionAsync(payUrl, back);
}

/** Shows one order with nothing under it but Home, so "back" never returns to a finished payment. Safe to call twice. */
export function showOrder(router: ReturnType<typeof useRouter>, id: string) {
  if (router.canDismiss()) router.dismissAll();
  else router.replace('/');
  router.push({ pathname: '/order/[id]', params: { id } } as unknown as Href);
}

export const orderStatus = (o: Order): string =>
  ({ waiting: 'Not paid yet', paid: 'Paid · being made', made: 'Made · waiting to go', ready: 'Ready for Goyar', sent: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled' })[o.status] ?? o.status;

/** "6 Dec" and "6 Dec, 4:10 pm", in the phone's own time zone. */
export const orderDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const orderMoment = (iso: string) => `${orderDay(iso)}, ${new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
