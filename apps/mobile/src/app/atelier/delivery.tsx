import { useState } from 'react';
import { Card, Loaded, Page, Says, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text } from '@/components/ui';
import { staffCall } from '@/lib/http';
import { findMe } from '@/lib/location';

type Pickup = { placeName: string; area: string; contact: string; lat: number; lng: number };
type Settings = { connected: boolean; pickup: Pickup | null };
const load = () => staffCall<Settings>('GET', '/v1/atelier/delivery-settings');

/** Where Goyar collects from. Set once; only a super admin can change it. */
export default function DeliverySettings() {
  const { data, error, reload } = useLoad(load);
  return (
    <Page title="Delivery settings">
      <Loaded data={data} error={error} reload={reload}>
        {(d) => <Form settings={d} />}
      </Loaded>
    </Page>
  );
}

function Form({ settings }: { settings: Settings }) {
  const isSuper = useIsSuper();
  const [p, setP] = useState(settings.pickup ?? { placeName: 'Uncollos studio', area: '', contact: '', lat: NaN, lng: NaN });
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState<{ text: string; good?: boolean }>({ text: '' });
  const pinned = Number.isFinite(p.lat);
  const pin = async () => {
    setBusy(true); setSays({ text: '' });
    const here = await findMe();
    if (here) setP((x) => ({ ...x, lat: here.lat, lng: here.lng }));
    else setSays({ text: 'Your location was not allowed.' });
    setBusy(false);
  };
  const save = async () => {
    setBusy(true); setSays({ text: '' });
    try { await staffCall('PUT', '/v1/atelier/delivery-settings', p); setSays({ text: 'Saved.', good: true }); } catch (e) { setSays({ text: problemOf(e) }); }
    setBusy(false);
  };
  return (
    <>
      <Card>
        <Text weight={800} size={13}>Where Goyar collects from</Text>
        <Field placeholder="Place name" value={p.placeName} onChangeText={(placeName) => setP({ ...p, placeName })} maxLength={80} />
        <Field placeholder="Area" value={p.area} onChangeText={(area) => setP({ ...p, area })} maxLength={60} />
        <Field placeholder="Who the rider asks for" value={p.contact} onChangeText={(contact) => setP({ ...p, contact })} maxLength={60} />
        <Button label={pinned ? 'Pinned · pin again' : 'Pin this place'} variant="soft" height={44} disabled={busy} onPress={() => { void pin(); }} />
        <Says text={says.text} good={says.good} />
        <Button label="Save" disabled={busy || !isSuper || !pinned || p.area.trim().length < 2} onPress={() => { void save(); }} />
      </Card>
      <Note>{settings.connected ? 'Goyar is connected. Press Pin only while standing at the pickup place.' : 'Goyar is not connected yet: its server has to be online and its key added to ours.'}</Note>
    </>
  );
}
