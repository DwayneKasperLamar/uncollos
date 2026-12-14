import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EventCover, eventDay, eventTime, eventWhere } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Button, Note, RoundButton, Text, money } from '@/components/ui';
import { getEvent } from '@/lib/api';
import { buyTickets } from '@/lib/me';
import { openPayment } from '@/lib/orders';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent } from '@/lib/types';

// One event: when and where, a few lines, and its ticket types, bought here.
export default function EventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ id: string; event: AppEvent | null; failed: boolean } | null>(null);

  const reload = useCallback(() => {
    getEvent(id)
      .then((event) => setData({ id, event, failed: false }))
      .catch(() => setData((was) => (was?.id === id && was.event ? was : { id, event: null, failed: true })));
  }, [id]);
  useEffect(reload, [reload]);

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
          <BuyTickets event={e} onBought={reload} />
        </ScrollView>
      )}
    </View>
  );
}

/** One kind of ticket at a time, up to ten. The server prices it again, and only Paystack's word makes a paid one yours. */
function BuyTickets({ event: e, onBought }: { event: AppEvent; onBought: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const [pick, setPick] = useState<{ id: string; qty: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  if (e.tickets.length === 0) return <Note>Tickets for this event are not on sale yet.</Note>;
  const chosen = e.tickets.find((t) => t.id === pick?.id);
  const qty = chosen ? Math.min(pick!.qty, chosen.left) : 0;
  const total = chosen ? chosen.price * qty : 0;
  const step = (id: string, left: number, by: number) => {
    setSays('');
    const next = Math.max(0, Math.min(10, left, (pick?.id === id ? pick.qty : 0) + by));
    setPick(next ? { id, qty: next } : null);
  };
  const buy = async () => {
    if (!chosen || !qty) return;
    setBusy(true);
    setSays('');
    try {
      const back = Linking.createURL('my-tickets');
      const started = await buyTickets(chosen.id, qty, total, back);
      if (started.payUrl) await openPayment(started.payUrl, back);
      setPick(null);
      onBought();
      router.push('/my-tickets' as Href);
    } catch (err) {
      setSays(err instanceof Error ? err.message : 'Could not get the ticket. Try again.');
      onBought();
    }
    setBusy(false);
  };
  return (
    <>
      <View style={{ gap: 8 }}>
        {e.tickets.map((t) => (
          <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.card, backgroundColor: c.card, opacity: t.left > 0 ? 1 : 0.55 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text weight={700} size={14}>{t.name}</Text>
              <Text weight={500} size={12} color="muted">{`${t.price ? money(t.price) : 'Free'} · ${t.left > 0 ? `${t.left} left` : 'Sold out'}`}</Text>
            </View>
            {t.left > 0 ? (
              <>
                <RoundButton label={`One fewer ${t.name}`} size={34} onPress={() => step(t.id, t.left, -1)}><Text weight={800} size={18}>−</Text></RoundButton>
                <Text weight={800} size={15} align="center" style={{ minWidth: 20 }}>{pick?.id === t.id ? String(qty) : '0'}</Text>
                <RoundButton label={`One more ${t.name}`} size={34} onPress={() => step(t.id, t.left, 1)}><Text weight={800} size={18}>+</Text></RoundButton>
              </>
            ) : null}
          </View>
        ))}
      </View>
      {says ? <Text color="bad" size={12} weight={700}>{says}</Text> : null}
      <Button label={busy ? 'Opening…' : qty ? `Get ${qty} ${qty === 1 ? 'ticket' : 'tickets'}` : 'Choose your tickets'} right={qty ? (total ? money(total) : 'Free') : undefined} disabled={busy || !qty} onPress={() => { void buy(); }} />
      <Note>You pay on Paystack’s secure page. Your tickets then sit under You, My tickets, each with a code to show at the door.</Note>
    </>
  );
}
