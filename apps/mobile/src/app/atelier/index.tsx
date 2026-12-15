import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Group, Row } from '@/components/Settings';
import { Page, Pill, useIsSuper, useMe } from '@/components/StaffUI';
import { Note, Text, tap } from '@/components/ui';
import { getChats, getDashboard, getPieces, type Dashboard } from '@/lib/staff';
import { useTheme } from '@/lib/theme';

function Count({ n, label, path, c, go }: { n: number | undefined; label: string; path?: string; c: ReturnType<typeof useTheme>['c']; go: (p: string) => () => void }) {
  return (
    <Pressable accessibilityRole={path ? 'button' : undefined} accessibilityLabel={`${n ?? 0} ${label}`} disabled={!path} onPress={() => { tap(); if (path) go(path)(); }}
      style={{ width: '48.5%', backgroundColor: c.card, borderRadius: 16, padding: 12 }}>
      <Text weight={900} size={24}>{n === undefined ? '–' : String(n)}</Text>
      <Text color="muted" size={11} weight={700}>{label}</Text>
    </Pressable>
  );
}

function Title({ children }: { children: string }) {
  return <Text color="muted" size={10} weight={800} style={{ letterSpacing: 1, textTransform: 'uppercase', marginTop: 4, marginLeft: 4 }}>{children}</Text>;
}

/** The Atelier on the phone, laid out in groups like Vulttra's admin: counts at the top, then Catalog, Sales, Stores, People and system. */
export default function Atelier() {
  const router = useRouter();
  const { c } = useTheme();
  const me = useMe();
  const isSuper = useIsSuper();
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [unpriced, setUnpriced] = useState<number | null>(null);
  const [waiting, setWaiting] = useState(0);
  useFocusEffect(useCallback(() => {
    getDashboard().then(setDash).catch(() => setDash(null));
    getChats().then((list) => setWaiting(list.filter((m) => m.unread).length)).catch(() => setWaiting(0));
    getPieces().then((list) => setUnpriced(list.filter((p) => p.kind === 'print' && p.priced === false).length)).catch(() => setUnpriced(null));
  }, []));
  const go = (path: string) => () => router.push(path as Href);
  const hint = (n?: number) => (n ? String(n) : undefined);
  return (
    <Page title="Atelier">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text color="muted" size={12} weight={600} style={{ flex: 1 }} lines={1}>{me?.email}</Text>
        <Pill label={isSuper ? 'Super admin' : 'Admin'} on />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
        <Count c={c} go={go} n={dash?.ordersToMove} label="Orders to move" path="/atelier/orders" />
        <Count c={c} go={go} n={isSuper ? dash?.storesWaiting : undefined} label="Stores waiting" path={isSuper ? '/atelier/stores' : undefined} />
        <Count c={c} go={go} n={dash?.copiesThisWeek} label="Copies sold this week" />
        <Count c={c} go={go} n={dash?.soldOut} label="Sold out" path="/atelier/pieces" />
      </View>
      {unpriced ? <Note>{`${unpriced} ${unpriced === 1 ? 'piece has' : 'pieces have'} no price yet.`}</Note> : null}

      <Title>Catalog</Title>
      <Group>
        <Row icon="plus" label="Add pictures" onPress={go('/atelier/add')} />
        <Row icon="art" label="Pieces" onPress={go('/atelier/pieces')} />
        <Row icon="home" label="Home page" onPress={go('/atelier/home')} />
        <Row icon="ticket" label="Events" onPress={go('/atelier/events')} />
        <Row icon="grid" label="Furniture" onPress={go('/atelier/furniture')} />
        <Row icon="eye" label="Films" onPress={go('/atelier/videos')} last />
      </Group>

      <Title>Sales</Title>
      <Group>
        <Row icon="bag" label="Orders" hint={hint(dash?.ordersToMove)} onPress={go('/atelier/orders')} last={!isSuper} />
        {isSuper ? <Row icon="ticket" label="Prices" onPress={go('/atelier/prices')} /> : null}
        {isSuper ? <Row icon="pin" label="Delivery settings" onPress={go('/atelier/delivery')} last /> : null}
      </Group>

      {isSuper ? (
        <>
          <Title>Stores</Title>
          <Group>
            <Row icon="box" label="Applications and partners" hint={hint(dash?.storesWaiting)} onPress={go('/atelier/stores')} />
            <Row icon="art" label="Album sales" hint={hint(dash?.albumRequests)} onPress={go('/atelier/album-sales')} last />
          </Group>
        </>
      ) : null}

      <Title>People and system</Title>
      <Group>
        <Row icon="bell" label="Website messages" hint={hint(waiting)} onPress={go('/atelier/messages')} />
        {isSuper ? <Row icon="user" label="Team" onPress={go('/atelier/team')} /> : null}
        <Row icon="eye" label="Logs" hint={isSuper ? 'Activity, errors' : 'Activity'} onPress={go('/atelier/logs')} last />
      </Group>

      <Note>Admins do the daily work; prices, stores, errors and the team are for super admins.</Note>
    </Page>
  );
}
