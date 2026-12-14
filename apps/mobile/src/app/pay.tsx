import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AddressForm, addressComplete, useAddress } from '@/components/AddressForm';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Note, Text, money } from '@/components/ui';
import { ApiError, checkOrder, checkoutQuote, getShipping, payAgain, placeOrder } from '@/lib/api';
import { openPayment, returnLink, showOrder } from '@/lib/orders';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { SavedAddress } from '@/lib/me';
import type { CheckoutQuote, ShippingArea, StartedOrder } from '@/lib/types';
import { useAddresses } from '@/lib/useAddresses';
import { useCartDetails } from '@/lib/useCartDetails';

/** Delivery address, the order's price, and Paystack. The order is saved on the server before any money moves, and it counts as paid
 * only when Paystack tells the server so. While payment is switched off the button says Soon. */
export default function Pay() {
  const router = useRouter();
  const { c } = useTheme();
  const { cart, pending, startOrder, settleOrder } = useStore();
  const { items, loading } = useCartDetails();
  const a = useAddress();
  const { setAddress } = useStore();
  const { list: saved } = useAddresses();
  const [typing, setTyping] = useState(false); // "+ Another address"
  const fields = (s: SavedAddress) => ({ name: s.name, phone: s.phone, street: s.street, city: s.city, state: s.state, lat: s.lat, lng: s.lng });
  const choose = (s: SavedAddress) => { setTyping(false); setAddress(fields(s)); };
  const chosen = typing ? null : (saved?.find((s) => s.street === a.street && s.city === a.city && s.phone === a.phone && s.name === a.name) ?? null);
  // Start on the main address when nothing has been typed yet.
  useEffect(() => {
    if (saved?.length && !a.street && !typing) setAddress(fields(saved[0]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [again, setAgain] = useState(0); // asks the server for the price once more
  const checked = useRef(false);

  // The server prices the whole order again whenever the cart or the state changes.
  const key = JSON.stringify([cart, a.state, again]);
  const [answer, setAnswer] = useState<{ key: string; price: CheckoutQuote | { problem: string } | null; areas: ShippingArea[] } | null>(null);
  useEffect(() => {
    if (!cart.length) return;
    let live = true;
    (async () => {
      const price = await checkoutQuote(cart, a.state);
      // An older server cannot price the whole order: show its delivery fees instead.
      const areas = price === null ? await getShipping() : [];
      if (live) setAnswer({ key, price, areas });
    })().catch(() => { if (live) setAnswer({ key, price: null, areas: [] }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // A payment started earlier may have gone through since: ask, so nobody pays twice for the same thing.
  useEffect(() => {
    if (checked.current || !pending) return;
    checked.current = true;
    checkOrder(pending.orderId).then((o) => {
      settleOrder(o);
      if (o.status !== 'waiting' && o.status !== 'cancelled') showOrder(router, o.id);
    }).catch(() => {});
  }, [pending, settleOrder, router]);

  const current = answer?.key === key ? answer : null;
  const price = current?.price && !('problem' in current.price) ? current.price : null;
  const gone = current?.price && 'problem' in current.price ? current.price.problem : '';
  const delivery = price?.delivery ?? null;
  const paymentsOn = !!price?.paymentsOn;
  const total = price?.total ?? null;
  const canPay = paymentsOn && total !== null && addressComplete(a) && !busy && cart.length > 0;

  const pay = async () => {
    if (total === null) return;
    setBusy(true);
    setProblem('');
    const what = JSON.stringify([cart, a, total]);
    try {
      let started: StartedOrder | null = null;
      // The same cart, address and total as the order already waiting: pay that one instead of making another.
      if (pending?.key === what) {
        try {
          started = await payAgain(pending.orderId, returnLink());
        } catch (e) {
          const status = e instanceof ApiError ? e.status : 0;
          // It no longer needs paying (it went through, or was cancelled): show it, never make a second one.
          if (status === 409) {
            settleOrder(await checkOrder(pending.orderId));
            showOrder(router, pending.orderId);
            return;
          }
          if (status !== 404) throw e;
        }
      }
      started ??= await placeOrder(cart, a, total, returnLink());
      startOrder(started.order.id, what);
      await openPayment(started.payUrl);
      showOrder(router, started.order.id);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Payment could not start. Try again.');
      setAgain((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <SubHeader title="Pay" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Label t="Deliver to" />
          {saved?.map((s) => <Method key={s.id} title={s.label} hint={`${s.street}, ${s.city}`} on={chosen?.id === s.id} live onPress={() => choose(s)} />)}
          {chosen ? (
            <Button label="+ Another address" variant="soft" height={42} onPress={() => { setTyping(true); setAddress({ name: a.name, phone: a.phone, street: '', city: '', state: '' }); }} />
          ) : <AddressForm />}

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
            <Text weight={800} size={13}>Delivery by Goyar</Text>
            {delivery ? <Text color="muted" size={11} weight={500}>{`${delivery.howLong} · ${money(delivery.fee)}`}</Text>
              : current?.areas.length ? current.areas.map((area) => <Text key={area.id} color="muted" size={11} weight={500}>{`${area.name}: ${money(area.fee)}, ${area.howLong.toLowerCase()}`}</Text>)
              : <Text color="muted" size={11} weight={500}>{a.state ? 'Checking the delivery fee…' : 'Choose your state to see the fee.'}</Text>}
          </View>

          <Label t="Pay with" />
          <Method title="Card or bank transfer" hint={paymentsOn ? 'Paystack' : 'Soon'} on={paymentsOn} />
          <Method title="Crypto" hint="Soon" />

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14 }}>
            <Row first k="Items" v={price ? money(price.itemsTotal) : loading ? '…' : money(items)} />
            <Row k="Delivery" v={delivery ? money(delivery.fee) : 'Not added yet'} />
            {total !== null && <Row bold k="Total" v={money(total)} />}
          </View>
          {gone ? <Text color="bad" size={12} weight={700}>{`${gone} Open the cart to change it.`}</Text> : null}
          {problem ? <Text color="bad" size={12} weight={700}>{problem}</Text> : null}
          <Button label={busy ? 'Opening Paystack…' : paymentsOn || !price ? 'Pay' : 'Pay · Soon'} right={total !== null ? money(total) : undefined} disabled={!canPay} onPress={() => { void pay(); }} height={52} />
          {paymentsOn && !addressComplete(a) ? <Text color="muted" size={11} weight={600} align="center">Fill in where it goes to pay.</Text> : null}
          <Note>{paymentsOn || !price
            ? 'You pay on Paystack’s secure page. We never see your card. Your order shows as paid once Paystack confirms the money.'
            : 'Payment is not switched on yet: nothing is charged and no order is placed. Your cart and address stay on this phone.'}</Note>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Row({ k, v, bold, first }: { k: string; v: string; bold?: boolean; first?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700}>{v}</Text>
    </View>
  );
}

function Label({ t }: { t: string }) {
  return <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase', marginBottom: -4 }}>{t}</Text>;
}

/** A way to pay. One that is not built or not switched on is greyed and says Soon. */
function Method({ title, hint, on, live, onPress }: { title: string; hint: string; on?: boolean; live?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="radio" disabled={!onPress} onPress={onPress} accessibilityState={{ disabled: !on && !live, selected: !!on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 16, padding: 13, opacity: on || live ? 1 : 0.55 }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? c.accent : c.off }} />
      <Text weight={800} size={13} style={{ flex: 1 }}>{title}</Text>
      <Text weight={800} size={11} color="muted" lines={1} style={{ flexShrink: 1 }}>{hint}</Text>
    </Pressable>
  );
}
