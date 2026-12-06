import { Pressable, ScrollView, View } from 'react-native';
import { Text, money, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

/** "Sat 12 Dec" and "7:30 pm", in the phone's own language and time zone. */
export const eventDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const eventTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
export const eventWhere = (e: AppEvent) => [e.venue, e.city].filter(Boolean).join(' · ');

// The cover colour is chosen in the Atelier and comes from the server, so it sits on its own block with no writing on it.
function Cover({ colour, height, round }: { colour: string; height: number; round?: number }) {
  return <View style={{ height, borderRadius: round ?? radius.card, backgroundColor: colour }} />;
}

/** The top of Home: the next event large, then the others in a row. With no events it says so, so the place is always there to find. */
export function EventsStrip({ events, onOpen }: { events: AppEvent[]; onOpen: (e: AppEvent) => void }) {
  const { c } = useTheme();
  if (!events.length) {
    return (
      <View style={{ paddingHorizontal: 12, paddingBottom: 6, gap: 10 }}>
        <View style={{ borderRadius: radius.card, backgroundColor: c.card, padding: 14, gap: 2 }}>
          <Text weight={800} size={11} color="muted">EVENTS AND TICKETS</Text>
          <Text weight={800} size={16}>No events yet</Text>
          <Text weight={500} size={12} color="muted">When we host one, it shows here with its tickets.</Text>
        </View>
        <Text weight={800} size={14} accessibilityRole="header" style={{ marginTop: 4 }}>New on the walls</Text>
      </View>
    );
  }
  const [first, ...rest] = events;
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 6, gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${first.title}, ${eventDay(first.startsAt)}`} onPress={() => { tap(); onOpen(first); }} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }], borderRadius: radius.card, backgroundColor: c.card, overflow: 'hidden' })}>
        <Cover colour={first.coverColour} height={96} round={0} />
        <View style={{ padding: 12, gap: 2 }}>
          <Text weight={800} size={11} color="muted">{eventDay(first.startsAt).toUpperCase()} · {eventTime(first.startsAt)}</Text>
          <Text weight={800} size={18} lines={2}>{first.title}</Text>
          <Text weight={500} size={12} color="muted" lines={1}>{eventWhere(first)}</Text>
          <Text weight={700} size={12} style={{ marginTop: 6 }}>{first.fromPrice !== null ? `Tickets from ${money(first.fromPrice)}` : first.tickets.length ? 'Sold out' : 'Tickets soon'}</Text>
        </View>
      </Pressable>
      {rest.length > 0 && (
        <>
          <Text weight={800} size={14} accessibilityRole="header">Happening soon</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {rest.map((e) => (
              <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`${e.title}, ${eventDay(e.startsAt)}`} onPress={() => { tap(); onOpen(e); }} style={({ pressed }) => ({ width: 150, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <Cover colour={e.coverColour} height={84} />
                <Text weight={700} size={12} lines={1} style={{ marginTop: 6 }}>{e.title}</Text>
                <Text weight={500} size={11} color="muted" lines={1}>{eventDay(e.startsAt)}{e.venue ? ` · ${e.venue}` : ''}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
      <Text weight={800} size={14} accessibilityRole="header" style={{ marginTop: 4 }}>New on the walls</Text>
    </View>
  );
}

export { Cover as EventCover };
