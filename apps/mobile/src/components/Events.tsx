import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { Text, money, tap } from './ui';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

/** "Sat 12 Dec" and "7:30 pm", in the phone's own language and time zone. */
export const eventDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const eventTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
export const eventWhere = (e: AppEvent) => [e.venue, e.city].filter(Boolean).join(' · ');

// The cover colour is chosen in the Atelier and comes from the server, so it sits on its own block with no writing on it.
export function EventCover({ colour, height, round, uri }: { colour: string; height: number; round?: number; uri?: string | null }) {
  return (
    <View style={{ height, borderRadius: round ?? radius.card, backgroundColor: colour, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} contentFit="cover" transition={200} cachePolicy="memory-disk" style={{ flex: 1 }} accessibilityLabel="The event" /> : null}
    </View>
  );
}

export function EventCard({ event: e, onPress }: { event: AppEvent; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${e.title}, ${eventDay(e.startsAt)}`} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }], borderRadius: radius.card, backgroundColor: c.card, overflow: 'hidden' })}>
      <EventCover colour={e.coverColour} uri={e.imageUrl} height={150} round={0} />
      <View style={{ padding: 12, gap: 2 }}>
        <Text weight={800} size={11} color="muted">{eventDay(e.startsAt).toUpperCase()} · {eventTime(e.startsAt)}</Text>
        <Text weight={800} size={18} lines={2}>{e.title}</Text>
        <Text weight={500} size={12} color="muted" lines={1}>{eventWhere(e)}</Text>
        <Text weight={700} size={12} style={{ marginTop: 6 }}>{e.fromPrice != null ? `Tickets from ${money(e.fromPrice)}` : e.tickets.length ? 'Sold out' : 'Tickets soon'}</Text>
      </View>
    </Pressable>
  );
}
