import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { EventCard } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Text } from '@/components/ui';
import { listEvents } from '@/lib/api';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

/** The Events tab (in the floating menu since 2026-12-25): every event the Atelier has switched on, soonest first. Opening one shows its tickets, to buy. */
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
    <Screen bottom={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 2 }}>
        <Text weight={800} size={24} accessibilityRole="header">Events</Text>
        <Text color="muted" size={12}>Tickets are sold here in the app.</Text>
      </View>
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
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 130, gap: 12 }} showsVerticalScrollIndicator={false} onScroll={navScroll} scrollEventThrottle={16}>
          {events.map((e) => <EventCard key={e.id} event={e} onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })} />)}
        </ScrollView>
      )}
    </Screen>
  );
}
