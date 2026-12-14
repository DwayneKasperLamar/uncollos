import { useState } from 'react';
import { Alert, Linking, Share, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { GoyarCard, Stickers } from '@/components/StaffDelivery';
import { Card, Loaded, Page, Pill, Says, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Text, money } from '@/components/ui';
import { orderMoment, orderStatus } from '@/lib/orders';
import { moveOrder, NEXT_STEP, getOrders, type StaffOrder } from '@/lib/staff';

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, setData, error, reload } = useLoad(getOrders);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const step = async (o: StaffOrder, to: string) => {
    setBusy(true); setSays('');
    try { setData(await moveOrder(o.id, to)); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Order">
      <Loaded data={data} error={error} reload={reload}>
        {(page) => {
          const o = page.orders.find((x) => x.id === id);
          if (!o) return <Text color="muted" size={13} weight={600}>That order is not here any more.</Text>;
          const next = NEXT_STEP[o.status];
          const address = [o.name, o.street, `${o.city}, ${o.state}`, o.phone].filter(Boolean).join('\n');
          return (
            <View style={{ gap: 12 }}>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text weight={800} size={16}>{o.number}</Text>
                  <Pill label={orderStatus({ status: o.status } as never)} on />
                </View>
                <Text color="muted" size={12} weight={600}>{`Ordered ${orderMoment(o.createdAt)} · ${o.email}`}</Text>
              </Card>
              <Card>
                {o.items.map((i, k) => (
                  <View key={k} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <Image source={i.imageUrl ? { uri: i.imageUrl } : null} contentFit="contain" style={{ width: 54, height: 54, borderRadius: 8 }} />
                    <View style={{ flex: 1 }}>
                      <Text weight={800} size={13} lines={2}>{i.title}</Text>
                      <Text color="muted" size={11} weight={600} lines={2}>{i.detail}</Text>
                    </View>
                    <Text weight={800} size={12}>{`${i.qty} × ${money(i.unitPrice)}`}</Text>
                  </View>
                ))}
              </Card>
              <Card>
                <Text weight={800} size={13}>Deliver to</Text>
                <Text size={13} weight={600}>{address}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Call" variant="soft" height={42} style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${o.phone.replace(/\s+/g, '')}`).catch(() => {})} />
                  <Button label="Share address" variant="soft" height={42} style={{ flex: 1 }} onPress={() => { Share.share({ message: address }).catch(() => {}); }} />
                </View>
              </Card>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text size={13} weight={600}>Pieces</Text><Text size={13} weight={700}>{money(o.itemsTotal)}</Text></View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text size={13} weight={600}>Delivery</Text><Text size={13} weight={700}>{money(o.deliveryFee)}</Text></View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text size={14} weight={800}>Total</Text><Text size={14} weight={800}>{money(o.total)}</Text></View>
                {o.note ? <Text color="muted" size={11} weight={500}>{o.note}</Text> : null}
              </Card>
              {o.status !== 'waiting' && o.status !== 'cancelled' ? <Stickers orderId={o.id} /> : null}
              {o.status !== 'waiting' && o.status !== 'cancelled' && o.status !== 'delivered' ? <GoyarCard orderId={o.id} /> : null}
              <Says text={says} />
              {next ? <Button label={next.label} disabled={busy} onPress={() => step(o, next.to)} /> : null}
              {o.status === 'waiting' ? <Text color="muted" size={12} weight={600}>Not paid yet. It moves on by itself when Paystack says it is paid.</Text> : null}
              {o.status === 'waiting' || o.status === 'paid' ? <Button label="Cancel this order" variant="line" height={44} disabled={busy} onPress={() => Alert.alert('Cancel this order?', o.status === 'paid' ? 'It is already paid. You will have to give the money back in Paystack.' : 'It has not been paid.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Cancel order', style: 'destructive', onPress: () => step(o, 'cancelled') }])} /> : null}
            </View>
          );
        }}
      </Loaded>
    </Page>
  );
}
