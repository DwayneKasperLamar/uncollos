import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Chip, Field, Note, RoundButton, Text, money, tap } from '@/components/ui';
import { checkoutQuote, getShipping } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Address, CheckoutQuote, ShippingArea } from '@/lib/types';
import { useCartDetails } from '@/lib/useCartDetails';

const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

/** Delivery address and the order's price. Taking money is not built yet, so the Pay button says Soon: nothing here pretends to have placed an order. */
export default function Pay() {
  const router = useRouter();
  const { c } = useTheme();
  const { cart, profile, address, setAddress } = useStore();
  const { items, loading } = useCartDetails();
  const [picking, setPicking] = useState(false);
  const a: Address = address ?? { name: profile?.name ?? '', phone: '', street: '', city: '', state: '' };
  const set = (patch: Partial<Address>) => setAddress({ ...a, ...patch });

  // The server prices the whole order again whenever the cart or the state changes.
  const key = JSON.stringify([cart, a.state]);
  const [answer, setAnswer] = useState<{ key: string; price: CheckoutQuote | 'gone' | null; areas: ShippingArea[] } | null>(null);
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

  const current = answer?.key === key ? answer : null;
  const price = current?.price && current.price !== 'gone' ? current.price : null;
  const delivery = price?.delivery ?? null;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">Pay</Text>
        <View style={{ width: 38 }} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Label t="Deliver to" />
          <Field placeholder="Full name" value={a.name} onChangeText={(name) => set({ name })} autoComplete="name" textContentType="name" />
          <Field placeholder="Phone number" value={a.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Field placeholder="Street address" value={a.street} onChangeText={(street) => set({ street })} autoComplete="street-address" textContentType="streetAddressLine1" />
          <Field placeholder="City or town" value={a.city} onChangeText={(city) => set({ city })} textContentType="addressCity" />
          <Pressable accessibilityRole="button" accessibilityLabel={a.state ? `State: ${a.state}. Change` : 'Choose your state'} accessibilityState={{ expanded: picking }} onPress={() => { tap(); setPicking((p) => !p); }}
            style={{ height: 52, borderRadius: 16, paddingHorizontal: 16, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text size={14} weight={600} color={a.state ? 'ink' : 'muted'}>{a.state || 'State'}</Text>
            <Text size={11} weight={800}>{picking ? 'Close' : a.state ? 'Change' : 'Choose'}</Text>
          </Pressable>
          {picking && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STATES.map((s) => <Chip key={s} label={s} on={a.state === s} onPress={() => { set({ state: s }); setPicking(false); }} />)}
            </View>
          )}

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
            <Text weight={800} size={13}>Delivery by Silkroad</Text>
            {delivery ? <Text color="muted" size={11} weight={500}>{`${delivery.howLong} · ${money(delivery.fee)}`}</Text>
              : current?.areas.length ? current.areas.map((area) => <Text key={area.id} color="muted" size={11} weight={500}>{`${area.name}: ${money(area.fee)}, ${area.howLong.toLowerCase()}`}</Text>)
              : <Text color="muted" size={11} weight={500}>{a.state ? 'Checking the delivery fee…' : 'Choose your state to see the fee.'}</Text>}
          </View>

          <Label t="Pay with" />
          <Method title="Card or bank transfer" />
          <Method title="Crypto" />

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14 }}>
            <Row first k="Items" v={price ? money(price.itemsTotal) : loading ? '…' : money(items)} />
            <Row k="Delivery" v={delivery ? money(delivery.fee) : 'Not added yet'} />
            {price?.total != null && <Row bold k="Total" v={money(price.total)} />}
          </View>
          {current?.price === 'gone' && <Text color="bad" size={12} weight={700}>Something in your cart can no longer be bought. Open the cart and take it out.</Text>}
          <Button label="Pay · Soon" right={price?.total != null ? money(price.total) : undefined} disabled height={52} />
          <Note>Payment is not switched on yet: nothing is charged and no order is placed. Your cart and address stay on this phone.</Note>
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

/** A way to pay that is not built yet: greyed, and says so. */
function Method({ title }: { title: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radio" accessibilityState={{ disabled: true }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 16, padding: 13, opacity: 0.55 }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.off }} />
      <Text weight={800} size={13} style={{ flex: 1 }}>{title}</Text>
      <Text weight={800} size={11} color="muted">Soon</Text>
    </View>
  );
}
