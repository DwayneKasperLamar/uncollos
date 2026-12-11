import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EventCover, eventDay, eventTime, eventWhere } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Button, Note, RoundButton, Text, money } from '@/components/ui';
import { getEvent } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

// One event: when and where, a few lines, and its ticket types. Buying is not built yet, so "Get tickets" is greyed out and says Soon.
export default function EventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ id: string; event: AppEvent | null; failed: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getEvent(id)
      .then((event) => { if (live) setData({ id, event, failed: false }); })
      .catch(() => { if (live) setData({ id, event: null, failed: true }); });
    return () => { live = false; };
  }, [id]);

  const loaded = data && data.id === id ? data : null;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const e = loaded?.event ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={goBack}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">Event</Text>
        <View style={{ width: 38 }} />
      </View>
      {!loaded ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text color="muted" size={13}>Loading…</Text></View>
      ) : !e ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 }}>
          <Text weight={800} size={16}>{loaded.failed ? 'Could not load this event' : 'This event is no longer here'}</Text>
          <Button label="Back to the store" variant="soft" height={42} onPress={goBack} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
          <EventCover colour={e.coverColour} uri={e.imageUrl} height={220} />
          <View style={{ gap: 3 }}>
            <Text weight={800} size={11} color="muted">{eventDay(e.startsAt).toUpperCase()} · {eventTime(e.startsAt)}</Text>
            <Text weight={800} size={24} accessibilityRole="header">{e.title}</Text>
            {eventWhere(e) ? <Text weight={500} size={13} color="muted">{eventWhere(e)}</Text> : null}
          </View>
          {e.about ? <Text weight={500} size={14}>{e.about}</Text> : null}
          <Text weight={800} size={16} accessibilityRole="header">Tickets</Text>
          {e.tickets.length === 0 ? (
            <Note>Tickets for this event are not on sale yet.</Note>
          ) : (
            <View style={{ gap: 8 }}>
              {e.tickets.map((t) => (
                <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: radius.card, backgroundColor: c.card }}>
                  <View style={{ gap: 2 }}>
                    <Text weight={700} size={14}>{t.name}</Text>
                    <Text weight={500} size={12} color="muted">{t.left > 0 ? `${t.left} left` : 'Sold out'}</Text>
                  </View>
                  <Text weight={800} size={15}>{money(t.price)}</Text>
                </View>
              ))}
            </View>
          )}
          <Button label="Get tickets · Soon" disabled onPress={() => {}} />
          <Note>Buying tickets in the app is coming soon. Until then, nothing here can be bought.</Note>
        </ScrollView>
      )}
    </View>
  );
}
