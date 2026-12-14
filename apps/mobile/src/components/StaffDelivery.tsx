// The delivery part of an order in the phone Atelier: ask Goyar for a rider, see where it stands, and see the QR stickers.
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { SvgXml } from 'react-native-svg';
import { Card, Says, problemOf } from '@/components/StaffUI';
import { Button, Field, Text, money } from '@/components/ui';
import { staffCall } from '@/lib/http';

type Delivery = {
  configured: boolean; canAsk: boolean; whyNot: string; status: string; fee: number | null; agreed: boolean; etaMinutes: number | null;
  pickupCode: string | null; rider: Record<string, string> | null; note: string; lat: number | null; lng: number | null;
};
type Label = { title: string; copyNo: number; editionSize: number; code: string; qrSvg: string };

const STATUS: Record<string, string> = {
  none: 'Not asked yet', retry: 'Goyar did not answer', requested: 'Looking for a rider', offered: 'Offered to a rider', assigned: 'Rider accepted',
  picked_up: 'Rider has it', at_drop: 'Rider is at the door', delivered: 'Delivered', failed: 'Coming back', returned: 'Came back', cancelled: 'Rider cancelled',
};
const CANCELLABLE = ['requested', 'offered', 'assigned'];
const ASKABLE = ['none', 'retry', 'cancelled', 'returned'];

export function GoyarCard({ orderId }: { orderId: string }) {
  const base = `/v1/atelier/orders/${encodeURIComponent(orderId)}/goyar`;
  const [d, setD] = useState<Delivery | null>(null);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const [point, setPoint] = useState('');
  const [code, setCode] = useState('');
  useFocusEffect(useCallback(() => { staffCall<Delivery>('GET', base).then(setD).catch((e: unknown) => setSays(problemOf(e))); }, [base]));
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setSays('');
    try { await fn(); setD(await staffCall<Delivery>('GET', base)); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  if (!d) return says ? <Says text={says} /> : null;
  const noPin = d.lat === null;
  // "4.8156, 7.0498", as a map app copies it
  const typed = point.split(',').map((x) => Number(x.trim()));
  const hasTyped = typed.length === 2 && typed.every((n) => Number.isFinite(n)) && point.includes(',');
  const idle = ASKABLE.includes(d.status);
  const onlyPinMissing = d.whyNot.includes('no map pin');

  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text weight={800} size={13}>Goyar</Text>
        <Text weight={800} size={12} color="muted">{STATUS[d.status] ?? d.status}</Text>
      </View>
      {d.pickupCode ? (
        <View style={{ gap: 2 }}>
          <Text color="muted" size={11} weight={600}>Pickup code. Tell the rider when they collect.</Text>
          <Text weight={900} size={28} style={{ letterSpacing: 6 }}>{d.pickupCode}</Text>
        </View>
      ) : null}
      {d.rider ? <Text size={12} weight={600}>{[d.rider.rider_first_name, d.rider.vehicle_colour, d.rider.vehicle_type, d.rider.vehicle_plate].filter(Boolean).join(' · ')}</Text> : null}
      {d.fee != null && d.status !== 'none' ? <Text size={12} weight={600}>{`${idle ? (d.agreed ? 'Your agreed price' : 'Goyar will charge') : 'Goyar charges'} ${money(d.fee)}${idle && d.etaMinutes ? ` · about ${d.etaMinutes} min` : ''}`}</Text> : null}
      {d.fee != null && d.status === 'none' && d.canAsk ? <Text size={12} weight={600}>{`${d.agreed ? 'Your agreed price' : 'Goyar will charge'} ${money(d.fee)}${d.etaMinutes ? ` · about ${d.etaMinutes} min` : ''}`}</Text> : null}
      {d.note ? <Text color="muted" size={12} weight={500}>{d.note}</Text> : null}
      {idle && !d.canAsk ? <Text color="muted" size={12} weight={500}>{d.whyNot}</Text> : null}
      {idle && noPin && onlyPinMissing ? <Field placeholder="Map point: 4.8156, 7.0498" value={point} onChangeText={setPoint} keyboardType="numbers-and-punctuation" maxLength={40} /> : null}
      <Says text={says} />
      {idle ? (
        <Button label={busy ? 'Asking…' : 'Ask Goyar for a rider'} height={44} disabled={busy || !(d.canAsk || (onlyPinMissing && hasTyped))}
          onPress={() => { void run(() => staffCall('POST', base, hasTyped && noPin ? { lat: typed[0], lng: typed[1] } : {})); }} />
      ) : null}
      {CANCELLABLE.includes(d.status) ? <Button label="Cancel the rider" variant="line" height={42} disabled={busy} onPress={() => { void run(() => staffCall('DELETE', base)); }} /> : null}
      {d.status === 'failed' ? (
        <>
          <Field placeholder="The code the returning rider shows" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={4} />
          <Button label="I have the parcel back" height={44} disabled={busy || code.length !== 4}
            onPress={() => { void run(async () => { const r = await staffCall<{ ok: boolean; triesLeft: number }>('POST', `${base}/returned`, { code }); if (!r.ok) throw new Error(`That code is wrong. ${r.triesLeft} tries left.`); }); }} />
        </>
      ) : null}
    </Card>
  );
}

export function Stickers({ orderId }: { orderId: string }) {
  const [labels, setLabels] = useState<Label[] | null>(null);
  const [says, setSays] = useState('');
  const show = () => { setSays(''); staffCall<Label[]>('GET', `/v1/atelier/orders/${encodeURIComponent(orderId)}/labels`).then(setLabels).catch((e: unknown) => setSays(problemOf(e))); };
  return (
    <Card>
      <Text weight={800} size={13}>QR stickers</Text>
      <Says text={says} />
      {!labels ? <Button label="Show the codes" variant="soft" height={42} onPress={show} /> : labels.length === 0 ? (
        <Text color="muted" size={12} weight={500}>No numbered copies on this order yet. They are made when the payment arrives.</Text>
      ) : labels.map((l) => (
        <View key={l.code} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <SvgXml xml={l.qrSvg} width={96} height={96} />
          <View style={{ flex: 1 }}>
            <Text weight={800} size={13} lines={2}>{l.title}</Text>
            <Text color="muted" size={11} weight={600}>{l.editionSize === 1 ? 'Single release' : `Copy ${l.copyNo} of ${l.editionSize}`}</Text>
          </View>
        </View>
      ))}
      <Text color="muted" size={11} weight={500}>Print them from the Atelier on the computer.</Text>
    </Card>
  );
}
