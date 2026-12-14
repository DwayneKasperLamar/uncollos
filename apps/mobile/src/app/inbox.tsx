import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text, tap } from '@/components/ui';
import { getInbox, markInboxRead, type Notice } from '@/lib/me';
import { orderDay } from '@/lib/orders';
import { useTheme } from '@/lib/theme';

/** The bell: what has happened, newest first. A dot marks what was not read yet. */
export default function Inbox() {
  const router = useRouter();
  const { c } = useTheme();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    getInbox().then((box) => { setNotices(box.notices); if (box.unread) markInboxRead().catch(() => {}); }).catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);
  const open = (n: Notice) => {
    tap();
    if (n.orderId) router.push({ pathname: '/order/[id]', params: { id: n.orderId } } as unknown as Href);
    else if (n.kind === 'tickets') router.push('/my-tickets' as Href);
  };

  return (
    <Screen>
      <SubHeader title="Notifications" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 10, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {failed && !notices ? (
          <View style={{ alignItems: 'center', gap: 10, paddingTop: 60 }}>
            <Icon name="wifiOff" size={36} color="muted" />
            <Text weight={800} size={15}>You are offline</Text>
            <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
          </View>
        ) : !notices ? (
          [0, 1, 2].map((i) => <View key={i} style={{ height: 70, borderRadius: 18, backgroundColor: c.soft }} />)
        ) : notices.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 6, paddingTop: 60 }}>
            <Icon name="bell" size={36} color="muted" />
            <Text weight={800} size={15}>Nothing yet</Text>
            <Text color="muted" size={12} weight={500}>News about your orders will show here.</Text>
          </View>
        ) : (
          notices.map((n) => (
            <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.title}${n.read ? '' : ', new'}`} onPress={() => open(n)}
              style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text weight={800} size={13}>{n.title}</Text>
                {n.body ? <Text color="muted" size={12} weight={500}>{n.body}</Text> : null}
                {n.createdAt ? <Text color="muted" size={10} weight={700}>{orderDay(n.createdAt)}</Text> : null}
              </View>
              {!n.read ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent, marginTop: 4 }} /> : null}
            </Pressable>
          ))
        )}
        <Button label="Phone alert settings" variant="soft" height={42} onPress={() => router.push('/notification-settings')} />
      </ScrollView>
    </Screen>
  );
}
