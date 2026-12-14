import { useState } from 'react';
import { Image, View } from 'react-native';
import { Card, Loaded, Page, Pill, Says, SwitchRow, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text, money } from '@/components/ui';
import { addEvent, addTicket, changeEvent, changeTicket, getEvents, pickPictures, uploadEventPhoto, type EventForm, type StaffEvent } from '@/lib/staff';

const two = (n: number) => String(n).padStart(2, '0');
/** The date as it is typed here: 2026-12-31 18:00, in this phone's time. */
const typed = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
const toIso = (text: string) => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) throw new Error('Write the date like 2026-12-31 18:00 (year-month-day hour:minute).');
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toISOString();
};
const EMPTY: EventForm = { title: '', venue: '', city: 'Port Harcourt', startsAt: '', about: '' };

/** Events and their tickets, on the phone. A new event starts switched off; switch it on to show it on Home and under Events. */
export default function Events() {
  const { data, setData, error, reload } = useLoad(getEvents);
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const run = async (fn: () => Promise<StaffEvent[]>, after?: () => void) => {
    setBusy(true); setSays('');
    try { setData(await fn()); after?.(); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Events">
      <Loaded data={data} error={error} reload={reload}>
        {(list) => (
          <View style={{ gap: 12 }}>
            <Note>An event has a date, a place, a picture and its ticket types. Buyers see the ones that are switched on. Buyers pay in the app with Paystack; a price of 0 is a free ticket. Checking tickets at the door is Soon.</Note>
            <Says text={says} />
            {open === 'new'
              ? <EventEditor key="new" initial={EMPTY} busy={busy} onCancel={() => setOpen(null)} onSave={(f) => run(() => addEvent({ ...f, startsAt: toIso(f.startsAt) }), () => setOpen(null))} />
              : <Button label="+ New event" onPress={() => setOpen('new')} />}
            {list.length === 0 ? <Note>No events yet.</Note> : list.map((e) => (
              <Card key={e.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {e.imageUrl ? <Image source={{ uri: e.imageUrl }} style={{ width: 54, height: 54, borderRadius: 12 }} /> : <View style={{ width: 54, height: 54, borderRadius: 12, backgroundColor: e.coverColour }} />}
                  <View style={{ flex: 1 }}>
                    <Text weight={800} size={14} lines={1}>{e.title}</Text>
                    <Text color="muted" size={11} weight={600} lines={1}>{`${new Date(e.startsAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} · ${e.venue || '[Venue]'}, ${e.city}`}</Text>
                  </View>
                  <Pill label={e.published ? 'On' : 'Off'} on={e.published} />
                </View>
                <SwitchRow label="Show in the app" value={e.published} disabled={busy} onChange={(v) => run(() => changeEvent(e.id, { published: v }))} />
                {open === e.id ? (
                  <>
                    <EventEditor initial={{ title: e.title, venue: e.venue, city: e.city, startsAt: typed(e.startsAt), about: e.about }} busy={busy} onCancel={() => setOpen(null)}
                      onSave={(f) => run(() => changeEvent(e.id, { ...f, startsAt: toIso(f.startsAt) }), () => setOpen(null))} />
                    <Tickets e={e} busy={busy} run={run} />
                  </>
                ) : <Button label="Edit, picture and tickets" variant="soft" height={42} onPress={() => setOpen(e.id)} />}
                {open === e.id ? (
                  <Button label={e.imageUrl ? 'Change the picture' : 'Add a picture'} variant="line" height={42} disabled={busy}
                    onPress={() => run(async () => { const [f] = await pickPictures(false); if (!f) return list; return uploadEventPhoto(e.id, f); })} />
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </Loaded>
    </Page>
  );
}

function EventEditor({ initial, busy, onSave, onCancel }: { initial: EventForm; busy: boolean; onSave: (f: EventForm) => void; onCancel: () => void }) {
  const [f, setF] = useState(initial);
  const set = (k: keyof EventForm) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  return (
    <View style={{ gap: 8 }}>
      <Field placeholder="Title" value={f.title} onChangeText={set('title')} maxLength={80} />
      <Field placeholder="When: 2026-12-31 18:00" value={f.startsAt} onChangeText={set('startsAt')} maxLength={16} autoCapitalize="none" />
      <Field placeholder="Venue" value={f.venue} onChangeText={set('venue')} maxLength={80} />
      <Field placeholder="City" value={f.city} onChangeText={set('city')} maxLength={60} />
      <Field placeholder="A few words about it" value={f.about} onChangeText={set('about')} maxLength={1000} multiline style={{ height: 90, paddingTop: 14, textAlignVertical: 'top' }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label="Save" style={{ flex: 1 }} height={44} disabled={busy || !f.title.trim() || !f.startsAt.trim()} onPress={() => onSave(f)} />
        <Button label="Close" variant="line" style={{ flex: 1 }} height={44} onPress={onCancel} />
      </View>
    </View>
  );
}

function Tickets({ e, busy, run }: { e: StaffEvent; busy: boolean; run: (fn: () => Promise<StaffEvent[]>, after?: () => void) => Promise<void> }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('');
  const num = (s: string) => Number(s.replace(/[^0-9]/g, ''));
  return (
    <View style={{ gap: 8 }}>
      <Text weight={800} size={13}>Tickets</Text>
      {e.tickets.length === 0 ? <Text color="muted" size={12} weight={500}>No ticket types yet.</Text> : e.tickets.map((t) => (
        <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text weight={700} size={13} lines={1}>{t.name}</Text>
            <Text color="muted" size={11} weight={600}>{`${money(t.price)} · ${t.sold} of ${t.quantity} sold`}</Text>
          </View>
          <Button label="+10" variant="soft" height={34} style={{ paddingHorizontal: 12 }} disabled={busy} onPress={() => run(() => changeTicket(t.id, { quantity: t.quantity + 10 }))} />
        </View>
      ))}
      <Field placeholder="New ticket name (General, VIP…)" value={name} onChangeText={setName} maxLength={40} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Field placeholder="Price ₦" value={price} onChangeText={setPrice} keyboardType="number-pad" maxLength={9} /></View>
        <View style={{ flex: 1 }}><Field placeholder="How many" value={qty} onChangeText={setQty} keyboardType="number-pad" maxLength={6} /></View>
      </View>
      <Button label="Add ticket type" variant="soft" height={42} disabled={busy || !name.trim() || !qty} onPress={() => run(() => addTicket(e.id, { name, price: num(price), quantity: num(qty) }), () => { setName(''); setPrice(''); setQty(''); })} />
    </View>
  );
}
