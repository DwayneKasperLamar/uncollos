// Super admins only (the server refuses everyone else). The starting price of every size; a category's or a piece's own price stays on the computer.
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Chips, Loaded, Page, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { getPrices, setOwnSize, setPrices, type OwnSize, type Prices, type Trio } from '@/lib/staff';

const LISTS = [
  { label: 'With a frame', key: 'unframed', framed: false, plain: false },
  { label: 'No frame', key: 'plain', framed: false, plain: true },
  { label: 'Already framed', key: 'framed', framed: true, plain: false },
] as const;

const num = (v: string): number | null => { const n = Math.round(Number(v.replace(/[^0-9.]/g, ''))); return v.trim() === '' || !Number.isFinite(n) ? null : n; };
const show = (n: number | null | undefined) => (n == null ? '' : String(n));

export default function PricesScreen() {
  const isSuper = useIsSuper();
  const { data, setData, error, reload } = useLoad(getPrices);
  if (!isSuper) return <Page title="Prices"><Note>Only a super admin can change prices.</Note></Page>;
  return (
    <Page title="Prices">
      <Loaded data={data} error={error} reload={reload}>
        {(p) => (p.ready ? <Editor p={p} onSaved={setData} /> : <Note>The price list is not set up yet. The server sets it up when it starts.</Note>)}
      </Loaded>
    </Page>
  );
}

function Editor({ p, onSaved }: { p: Prices; onSaved: (p: Prices) => void }) {
  const [list, setList] = useState(0);
  const [typed, setTyped] = useState<Record<string, string>>({}); // "<list key>:<size id>" -> what was typed
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const L = LISTS[list];
  const current = (sizeId: string) => (p.starting[sizeId] as Trio | undefined)?.[L.key];
  const value = (sizeId: string) => typed[`${L.key}:${sizeId}`] ?? show(current(sizeId));

  const save = async () => {
    setBusy(true); setSays(''); setGood(false);
    try {
      const cells = Object.entries(typed).map(([k, v]) => {
        const [key, sizeId] = k.split(':');
        const l = LISTS.find((x) => x.key === key)!;
        return { sizeId, framed: l.framed, plain: l.plain, amount: num(v) };
      });
      if (cells.length === 0) { setSays('Nothing to save.'); setBusy(false); return; }
      await setPrices(cells);
      onSaved(await getPrices());
      setTyped({}); setSays('Prices saved.'); setGood(true);
    } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };

  return (
    <View style={{ gap: 12 }}>
      <Chips>{LISTS.map((l, i) => <Chip key={l.key} label={l.label} on={list === i} onPress={() => setList(i)} />)}</Chips>
      <Card>
        <Text color="muted" size={11} weight={500}>{`${L.label}: the starting price in naira for each size. Leave one empty and that size is not sold this way.`}</Text>
        {p.sizes.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text weight={700} size={13} style={{ flex: 1 }}>{`${s.label}${s.isDefault ? ' · first shown' : ''}`}</Text>
            <Field style={{ width: 130, height: 42 }} keyboardType="number-pad" placeholder="No price" value={value(s.id)} onChangeText={(t) => setTyped((o) => ({ ...o, [`${L.key}:${s.id}`]: t }))} />
          </View>
        ))}
        <Says text={says} good={good} />
        <Button label="Save prices" disabled={busy || Object.keys(typed).length === 0} onPress={save} />
      </Card>
      <OwnSizeCard own={p.ownSize} />
    </View>
  );
}

function OwnSizeCard({ own }: { own: OwnSize }) {
  const [on, setOn] = useState(own.on);
  const [framed, setFramed] = useState(show(own.framedPerSqft));
  const [plain, setPlain] = useState(show(own.plainPerSqft));
  const [smallest, setSmallest] = useState(show(own.smallestPrice));
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setSays(''); setGood(false);
    try {
      await setOwnSize({ ...own, on, framedPerSqft: num(framed), plainPerSqft: num(plain), smallestPrice: num(smallest) });
      setSays('Saved.'); setGood(true);
    } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <Text weight={800} size={14}>Your own size</Text>
      <SwitchRow label="Buyers may type their own size" hint="Priced by the square foot. One square foot is 12 in × 12 in." value={on} onChange={setOn} />
      <Text weight={700} size={12} color="muted">With a frame, per square foot (₦)</Text>
      <Field keyboardType="number-pad" value={framed} onChangeText={setFramed} placeholder="Not set" />
      <Text weight={700} size={12} color="muted">No frame, per square foot (₦)</Text>
      <Field keyboardType="number-pad" value={plain} onChangeText={setPlain} placeholder="Not set" />
      <Text weight={700} size={12} color="muted">Smallest price (₦)</Text>
      <Field keyboardType="number-pad" value={smallest} onChangeText={setSmallest} placeholder="Not set" />
      <Says text={says} good={good} />
      <Button label="Save own-size prices" variant="soft" disabled={busy} onPress={save} />
    </Card>
  );
}
