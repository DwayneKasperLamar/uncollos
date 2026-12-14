import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { eventDay, eventTime } from '@/components/Events';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Note, Text, money } from '@/components/ui';
import { checkTickets, getMyTickets, type TicketOrder } from '@/lib/me';
import { useTheme } from '@/lib/theme';

/** You → My tickets. They are kept on the server, so a lost phone does not lose them. */
export default function MyTickets() {
  const router = useRouter();
  const { c } = useTheme();
  const [tickets, setTickets] = useState<TicketOrder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const load = useCallback(() => {
    setFailed(false);
    getMyTickets()
      .then(async (list) => {
        setTickets(list);
        // Ask after anything still waiting: Paystack may have the money by now.
        const waiting = list.filter((t) => t.status === 'waiting').slice(0, 3);
        if (!waiting.length) return;
        await Promise.all(waiting.map((t) => checkTickets(t.id).catch(() => null)));
        setTickets(await getMyTickets());
      })
      .catch(() => setFailed(true));
  }, []);
  useFocusEffect(load);
  const check = async (id: string) => {
    setBusy(id);
    await checkTickets(id).catch(() => null);
    load();
    setBusy('');
  };

  return (
    <Screen>
      <SubHeader title="My tickets" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        {failed && !tickets ? (
          <View style={{ alignItems: 'center', gap: 10, paddingTop: 60 }}>
            <Icon name="wifiOff" size={36} color="muted" />
            <Text weight={800} size={15}>Could not load your tickets</Text>
            <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} />
          </View>
        ) : !tickets ? (
          <Text color="muted" size={13}>Loading…</Text>
        ) : tickets.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 8, paddingTop: 60 }}>
            <Icon name="ticket" size={36} color="muted" />
            <Text weight={800} size={15}>No tickets yet</Text>
            <Button label="See events" variant="soft" height={42} onPress={() => router.push('/events' as Href)} style={{ paddingHorizontal: 28 }} />
          </View>
        ) : (
          tickets.map((t) => (
            <View key={t.id} style={{ backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 8 }}>
              <Text weight={800} size={11} color="muted">{eventDay(t.startsAt).toUpperCase()} · {eventTime(t.startsAt)}</Text>
              <Text weight={900} size={18}>{t.eventTitle}</Text>
              <Text color="muted" size={12} weight={600}>{[t.venue, t.city].filter(Boolean).join(' · ')}</Text>
              <Text weight={700} size={13}>{`${t.qty} × ${t.ticketName} · ${t.total ? money(t.total) : 'Free'}`}</Text>
              {t.status === 'paid' ? t.codes.map((code) => (
                <View key={code} style={{ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.off, borderRadius: 12, padding: 12, alignItems: 'center', gap: 2 }}>
                  <Text weight={900} size={24} style={{ letterSpacing: 3 }}>{code}</Text>
                  <Text color="muted" size={11} weight={600}>Admits one. Show this at the door.</Text>
                </View>
              )) : t.status === 'refund' ? (
                <Text color="bad" size={12} weight={700}>These sold out before your payment arrived. Your money will be returned.</Text>
              ) : (
                <>
                  <Text color="muted" size={12} weight={600}>We have not had the payment yet.</Text>
                  <Button label={busy === t.id ? 'Checking…' : 'Check again'} variant="soft" height={42} disabled={busy === t.id} onPress={() => { void check(t.id); }} />
                </>
              )}
            </View>
          ))
        )}
        <Note>Keep a code to yourself: whoever shows it first may be let in.</Note>
      </ScrollView>
    </Screen>
  );
}
