import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { EventCard } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text } from '@/components/ui';
import { listEvents } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

/** Every event the Atelier has switched on, soonest first. Opening one shows its tickets (buying them is Soon). */
export default function Events() {
  const router = useRouter();
  const { c } = useTheme();
  const [events, setEvents] = useState<AppEvent[] | null>(null);
  const [offline, setOffline] = useState(false);
  const load = useCallback(() => {
    setOffline(false);
    listEvents().then(setEvents).catch(() => setOffline(true));
  }, []);
  useFocusEffect(load);

  return (
    <Screen>
      <SubHeader title="Events and tickets" />
      {offline && !events ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 10, paddingHorizontal: 40 }}>
          <Icon name="wifiOff" size={40} color="muted" />
          <Text weight={800} size={16}>You are offline</Text>
          <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : events === null ? (
        <View style={{ paddingHorizontal: 12, gap: 12 }}>{[0, 1].map((i) => <View key={i} style={{ height: 150, borderRadius: radius.card, backgroundColor: c.soft }} />)}</View>
      ) : events.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 100, gap: 8, paddingHorizontal: 40 }}>
          <Icon name="ticket" size={40} color="muted" />
          <Text weight={800} size={16}>No events yet</Text>
          <Text color="muted" size={12} weight={500} align="center">When we host one, it shows here with its tickets.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 30, gap: 12 }} showsVerticalScrollIndicator={false}>
          {events.map((e) => <EventCard key={e.id} event={e} onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} />)}
        </ScrollView>
      )}
    </Screen>
  );
}
