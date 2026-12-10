import { useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { Card, Chips, Loaded, Page, Pill, useLoad } from '@/components/StaffUI';
import { Chip, Note, Text, money } from '@/components/ui';
import { orderDay, orderStatus } from '@/lib/orders';
import { getOrders } from '@/lib/staff';

const GROUPS: { label: string; has: string[] | null }[] = [
  { label: 'To do', has: ['paid', 'made', 'ready'] }, { label: 'Sent', has: ['sent'] }, { label: 'Delivered', has: ['delivered'] }, { label: 'All', has: null },
];

export default function StaffOrders() {
  const router = useRouter();
  const { data, error, reload } = useLoad(getOrders);
  const [group, setGroup] = useState(0);
  return (
    <Page title="Orders">
      <Chips>{GROUPS.map((g, i) => <Chip key={g.label} label={g.label} on={group === i} onPress={() => setGroup(i)} />)}</Chips>
      <Loaded data={data} error={error} reload={reload}>
        {(page) => {
          if (!page.ready) return <Note>Orders are not set up on the server yet. It sets itself up when it starts.</Note>;
          const list = page.orders.filter((o) => !GROUPS[group].has || GROUPS[group].has!.includes(o.status));
          return (
            <View style={{ gap: 10 }}>
              {!page.paymentsOn ? <Note>Paystack is not switched on yet, so no order can be paid for.</Note> : null}
              {list.length === 0 ? <Text color="muted" size={13} weight={600}>Nothing here.</Text> : null}
              {list.map((o) => (
                <Card key={o.id} label={`Order ${o.number}`} onPress={() => router.push({ pathname: '/atelier/order/[id]', params: { id: o.id } } as unknown as Href)}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text weight={800} size={14} lines={1} style={{ flex: 1 }}>{`${o.number} · ${o.name}`}</Text>
                    <Pill label={orderStatus({ status: o.status } as never)} on={['paid', 'made', 'ready'].includes(o.status)} />
                  </View>
                  {o.items.some((i) => i.imageUrl) ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {o.items.slice(0, 4).map((i, k) => <Image key={k} source={i.imageUrl ? { uri: i.imageUrl } : null} contentFit="contain" style={{ width: 44, height: 44, borderRadius: 8 }} />)}
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text color="muted" size={11} weight={600}>{`${orderDay(o.createdAt)} · ${o.items.reduce((n, i) => n + i.qty, 0)} items · ${o.city}`}</Text>
                    <Text weight={800} size={13}>{money(o.total)}</Text>
                  </View>
                </Card>
              ))}
            </View>
          );
        }}
      </Loaded>
    </Page>
  );
}
