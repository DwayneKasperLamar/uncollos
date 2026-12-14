import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Switch, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Note, RoundButton, Text, money } from '@/components/ui';
import { checkOrder, payAgain } from '@/lib/api';
import { getDelivery, getMyCertificate, setShowOwner, type BuyerDelivery, type MyCertificate } from '@/lib/me';
import { openPayment, orderMoment, orderStatus, returnLink } from '@/lib/orders';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Order } from '@/lib/types';

const ORDER = ['waiting', 'paid', 'made', 'ready', 'sent', 'delivered'];

/** One order: where it has got to, where it is going and what is in it. Every fact here is the server's. */
export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { settleOrder } = useStore();
  const [order, setOrder] = useState<Order | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [asks, setAsks] = useState(0);
  const [rider, setRider] = useState<BuyerDelivery | null>(null);

  const load = useCallback(() => {
    checkOrder(id)
      .then((o) => { setOrder(o); setProblem(''); settleOrder(o); })
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : 'Could not load this order.'));
  }, [id, settleOrder]);
  useFocusEffect(load);
  // Who is bringing it, and the code to say at the door. Only answered while a rider has the order.
  useFocusEffect(useCallback(() => { getDelivery(id).then(setRider).catch(() => setRider(null)); }, [id]));

  // Paystack can take a few seconds to confirm: while it is unpaid, ask a few more times by itself.
  useEffect(() => {
    if (order?.status !== 'waiting' || asks >= 5) return;
    const t = setTimeout(() => { setAsks((n) => n + 1); load(); }, 4000);
    return () => clearTimeout(t);
  }, [order, asks, load]);

  const pay = async () => {
    setBusy(true);
    setProblem('');
    try {
      const started = await payAgain(id, returnLink());
      await openPayment(started.payUrl);
      setAsks(0);
      load();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Payment could not start. Try again.');
      load();
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const reached = order ? ORDER.indexOf(order.status) : -1;
  const furnitureOnly = !!order && order.items.every((i) => i.kind === 'furniture');

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={goBack}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">{order ? order.number : 'Order'}</Text>
        <View style={{ width: 38 }} />
      </View>

      {!order ? (
        problem ? (
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 80, gap: 10, paddingHorizontal: 40 }}>
            <Text weight={700} size={13} align="center">{problem}</Text>
            <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: 16, gap: 12 }}>{[90, 200, 120].map((h) => <View key={h} style={{ height: h, borderRadius: 18, backgroundColor: c.soft }} />)}</View>
        )
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12 }} showsVerticalScrollIndicator={false}>
          <Text weight={900} size={22}>{orderStatus(order)}</Text>
          {order.status === 'waiting' && (
            <>
              <Text color="muted" size={12} weight={500}>We have not had the payment yet. If you have just paid, give it a moment. If not, you can pay now.</Text>
              <Button label={busy ? 'Opening Paystack…' : 'Pay now'} right={money(order.total)} disabled={busy} onPress={() => { void pay(); }} />
              <Button label="Check again" variant="soft" height={42} onPress={() => { setAsks(0); load(); }} />
            </>
          )}
          {problem ? <Text color="bad" size={12} weight={700}>{problem}</Text> : null}

          {order.status !== 'cancelled' && order.status !== 'waiting' && (
            <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 14 }}>
              <Step done label="Paid" note={order.steps.paid ? orderMoment(order.steps.paid) : ''} />
              <Step done={reached >= ORDER.indexOf('made')} label={furnitureOnly ? 'Made ready' : 'Printed and framed'} note={order.steps.made ? orderMoment(order.steps.made) : ''} />
              <Step done={reached >= ORDER.indexOf('sent')} label="On its way with Goyar" note={order.steps.sent ? orderMoment(order.steps.sent) : order.deliveryTime} />
              <Step done={order.status === 'delivered'} label="Delivered" note={order.steps.delivered ? orderMoment(order.steps.delivered) : ''} />
            </View>
          )}
          {order.status === 'cancelled' && <Text color="muted" size={12} weight={500}>This order was cancelled.</Text>}

          {rider?.deliveryCode && order.status !== 'delivered' && order.status !== 'cancelled' ? (
            <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
              <Text weight={800} size={13}>{rider.riderFirstName ? `${rider.riderFirstName} is bringing it` : 'A Goyar rider has it'}</Text>
              {rider.vehicle || rider.plate ? <Text color="muted" size={12} weight={500}>{[rider.vehicle, rider.plate].filter(Boolean).join(' · ')}</Text> : null}
              <Text color="muted" size={12} weight={600} style={{ marginTop: 6 }}>Your delivery code</Text>
              <Text weight={900} size={30} style={{ letterSpacing: 6 }}>{rider.deliveryCode}</Text>
              <Text color="muted" size={11} weight={500}>Say it to the rider at your door, and only then.</Text>
            </View>
          ) : null}

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 3 }}>
            <Text weight={800} size={13}>Deliver to</Text>
            <Text color="muted" size={12} weight={500}>{`${order.name} · ${order.phone}`}</Text>
            <Text color="muted" size={12} weight={500}>{`${order.street}, ${order.city}, ${order.state}`}</Text>
          </View>

          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 12 }}>
            {order.items.map((i, k) => (
              <View key={k} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Image source={i.imageUrl ? { uri: i.imageUrl } : null} contentFit="contain" style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: c.soft }} />
                <View style={{ flex: 1 }}>
                  <Text weight={800} size={12}>{i.qty > 1 ? `${i.qty} × ${i.title}` : i.title}</Text>
                  <Text color="muted" size={11} weight={500}>{i.detail}</Text>
                  {i.copyNo ? <Text size={11} weight={800}>{i.editionSize === 1 ? 'Single release' : `Copy No. ${i.copyNo} of ${i.editionSize}`}</Text> : null}
                </View>
                <Text weight={800} size={12}>{money(i.unitPrice * i.qty)}</Text>
              </View>
            ))}
            <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingTop: 10, gap: 6 }}>
              <Total k="Items" v={money(order.itemsTotal)} />
              <Total k="Delivery" v={money(order.deliveryFee)} />
              <Total k="Total" v={money(order.total)} bold />
            </View>
          </View>
          {order.status !== 'waiting' && order.status !== 'cancelled'
            ? order.items.filter((i) => i.copyNo).map((i) => <CopyCertificate key={i.pieceId} artworkId={i.pieceId} title={i.title} noFrame={i.detail.toLowerCase().includes('no frame')} />)
            : null}
          <Note>Help with an order from inside the app is Soon.</Note>
        </ScrollView>
      )}
    </Screen>
  );
}

/** The certificate of a copy the buyer owns: open it, and choose whether it shows their name (off to begin with). */
function CopyCertificate({ artworkId, title, noFrame }: { artworkId: string; title: string; noFrame: boolean }) {
  const router = useRouter();
  const { c } = useTheme();
  const [mine, setMine] = useState<MyCertificate | null>(null);
  const [says, setSays] = useState('');
  useEffect(() => { getMyCertificate(artworkId).then(setMine).catch(() => setMine(null)); }, [artworkId]);
  if (!mine) return null;
  const flip = (on: boolean) => {
    setSays('');
    setMine({ ...mine, showOwner: on });
    setShowOwner(artworkId, on).then(setMine).catch((e: unknown) => { setMine(mine); setSays(e instanceof Error ? e.message : 'Could not change it.'); });
  };
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 10 }}>
      <Text weight={800} size={13}>{`Certificate · ${title}`}</Text>
      {noFrame ? (
        <Text color="muted" size={12} weight={500}>A print with no frame carries general information only.</Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text size={13} weight={600} style={{ flex: 1 }}>Show my name on the certificate</Text>
          <Switch accessibilityLabel="Show my name on the certificate" value={mine.showOwner} onValueChange={flip} trackColor={{ true: c.accent, false: c.off }} thumbColor={c.card} />
        </View>
      )}
      {says ? <Text color="bad" size={11} weight={700}>{says}</Text> : null}
      <Button label="Open certificate" variant="soft" height={42} onPress={() => router.push(`/c/${mine.url.split('/').pop()}` as Href)} />
    </View>
  );
}

function Step({ done, label, note }: { done: boolean; label: string; note: string }) {
  const { c } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}, ${done ? 'done' : 'not yet'}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.accent : 'transparent', borderWidth: done ? 0 : 2, borderColor: c.off }}>
        {done ? <Icon name="check" size={13} color="artInk" /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text weight={800} size={13} color={done ? 'ink' : 'muted'}>{label}</Text>
        {note ? <Text color="muted" size={11} weight={500}>{note}</Text> : null}
      </View>
    </View>
  );
}

function Total({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700}>{v}</Text>
    </View>
  );
}
