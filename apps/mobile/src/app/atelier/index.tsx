import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Group, Row } from '@/components/Settings';
import { Card, Page, Pill, useIsSuper, useMe } from '@/components/StaffUI';
import { Note, Text } from '@/components/ui';
import type { IconName } from '@/components/icons';
import { getOrders, getPieces } from '@/lib/staff';

export default function Atelier() {
  const router = useRouter();
  const me = useMe();
  const isSuper = useIsSuper();
  const [todo, setTodo] = useState<number | null>(null);
  const [unpriced, setUnpriced] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    getOrders().then((p) => setTodo(p.orders.filter((o) => ['paid', 'made', 'ready'].includes(o.status)).length)).catch(() => setTodo(null));
    getPieces().then((list) => setUnpriced(list.filter((p) => p.kind === 'print' && p.priced === false).length)).catch(() => setUnpriced(null));
  }, []));
  const go = (path: string) => () => router.push(path as Href);
  const tile = (icon: IconName, label: string, path: string, hint?: string) => <Row key={label} icon={icon} label={label} hint={hint} onPress={go(path)} />;
  return (
    <Page title="Atelier">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text color="muted" size={12} weight={600} style={{ flex: 1 }} lines={1}>{me?.email}</Text>
        <Pill label={isSuper ? 'Super admin' : 'Admin'} on />
      </View>
      <Card>
        <Text weight={800} size={14}>Waiting for you</Text>
        <Text size={13} weight={600}>{todo === null ? 'Looking…' : todo === 0 ? 'No orders to move along.' : `${todo} ${todo === 1 ? 'order' : 'orders'} to move along`}</Text>
        {unpriced ? <Text size={13} weight={600}>{`${unpriced} ${unpriced === 1 ? 'piece has' : 'pieces have'} no price yet`}</Text> : null}
      </Card>
      <Group>
        {tile('bag', 'Orders', '/atelier/orders', todo ? String(todo) : undefined)}
        {tile('plus', 'Add pictures', '/atelier/add')}
        {tile('art', 'Pieces', '/atelier/pieces')}
        {isSuper ? tile('ticket', 'Prices', '/atelier/prices') : null}
        {tile('home', 'Home page', '/atelier/home')}
        {isSuper ? tile('user', 'Team', '/atelier/team') : null}
        <Row icon="ticket" label="Events" hint="Soon" dim />
        <Row icon="grid" label="Furniture" hint="Soon" dim />
        <Row icon="eye" label="Videos" hint="Soon" dim last />
      </Group>
      <Note>Events, Furniture and Videos are still done on the computer Atelier. Admins do the daily work; prices, deleting and the team are for super admins.</Note>
    </Page>
  );
}
