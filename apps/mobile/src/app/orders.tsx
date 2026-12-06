import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text, money, tap } from '@/components/ui';
import { checkOrder, listOrders } from '@/lib/api';
import { orderDay, orderStatus } from '@/lib/orders';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Order } from '@/lib/types';

export default function Orders() {
  const router = useRouter();
  const { c } = useTheme();
  const { pending, settleOrder } = useStore();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [problem, setProblem] = useState('');
  const pendingId = pending?.orderId;

  const load = useCallback(() => {
    setProblem('');
    // An order just sent to Paystack is asked about first, so the list is up to date.
    (pendingId ? checkOrder(pendingId).then(settleOrder).catch(() => {}) : Promise.resolve())
      .then(listOrders)
      .then(setOrders)
      .catch((e: unknown) => setProblem(e instanceof Error ? e.message : 'Could not load your orders.'));
  }, [pendingId, settleOrder]);
  useFocusEffect(load);

  return (
    <Screen>
      <SubHeader title="Orders" />
      {problem && !orders ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 80, gap: 10, paddingHorizontal: 40 }}>
          <Icon name="wifiOff" size={40} color="muted" />
          <Text weight={700} size={13} align="center">{problem}</Text>
          <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : orders === null ? (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>{[0, 1].map((i) => <View key={i} style={{ height: 112, borderRadius: 18, backgroundColor: c.soft }} />)}</View>
      ) : orders.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 8, paddingHorizontal: 40 }}>
          <Icon name="bag" size={40} color="muted" />
          <Text weight={800} size={16}>No orders yet</Text>
          <Text color="muted" size={12} weight={500} align="center">What you buy shows here, with where it has got to.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12 }} showsVerticalScrollIndicator={false}>
          {orders.map((o) => {
            const count = o.items.reduce((n, i) => n + i.qty, 0);
            return (
              <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`Order ${o.number}, ${orderStatus(o)}`} onPress={() => { tap(); router.push({ pathname: '/order/[id]', params: { id: o.id } } as unknown as Href); }}
                style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 10, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text weight={800} size={14}>{o.number}</Text>
                  <View style={{ backgroundColor: o.status === 'waiting' || o.status === 'cancelled' ? c.soft : c.glassAccent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text weight={800} size={10}>{orderStatus(o)}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {o.items.slice(0, 4).map((i, k) => <Image key={k} source={i.imageUrl ? { uri: i.imageUrl } : null} contentFit="contain" style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: c.soft }} />)}
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text color="muted" size={11} weight={600}>{`${orderDay(o.createdAt)} · ${count} ${count === 1 ? 'item' : 'items'}`}</Text>
                  <Text weight={800} size={13}>{money(o.total)}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}
