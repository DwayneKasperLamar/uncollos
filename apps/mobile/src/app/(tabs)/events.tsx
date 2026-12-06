import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { EventCover, eventDay, eventTime, eventWhere } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Text, money, tap } from '@/components/ui';
import { listEvents } from '@/lib/api';
import { navScroll } from '@/lib/nav';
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
    <Screen bottom={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 }}>
        <Text weight={800} size={24} accessibilityRole="header">Events and tickets</Text>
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
        <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 130, gap: 12 }} showsVerticalScrollIndicator={false}>
          {events.map((e) => (
            <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${e.title}, ${eventDay(e.startsAt)}`} onPress={() => { tap(); router.push({ pathname: '/event/[id]', params: { id: e.id } }); }}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }], borderRadius: radius.card, backgroundColor: c.card, overflow: 'hidden' })}>
              <EventCover colour={e.coverColour} height={96} round={0} />
              <View style={{ padding: 12, gap: 2 }}>
                <Text weight={800} size={11} color="muted">{eventDay(e.startsAt).toUpperCase()} · {eventTime(e.startsAt)}</Text>
                <Text weight={800} size={18} lines={2}>{e.title}</Text>
                <Text weight={500} size={12} color="muted" lines={1}>{eventWhere(e)}</Text>
                <Text weight={700} size={12} style={{ marginTop: 6 }}>{e.fromPrice !== null ? `Tickets from ${money(e.fromPrice)}` : e.tickets.length ? 'Sold out' : 'Tickets soon'}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}
