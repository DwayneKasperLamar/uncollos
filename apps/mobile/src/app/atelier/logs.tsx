import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, Chips, Page, Says, problemOf, useIsSuper } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { getActivity, getErrors, type ActivityLine, type ErrorLine } from '@/lib/staff';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** Two logs. Activity: who did what in the Atelier, and when (it cannot be changed). Errors: what went wrong on the server (super admins only). */
export default function Logs() {
  const isSuper = useIsSuper();
  const [tab, setTab] = useState<'activity' | 'errors'>('activity');
  const [level, setLevel] = useState('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [rows, setRows] = useState<(ActivityLine | ErrorLine)[] | null>(null);
  const [more, setMore] = useState(true);
  const [says, setSays] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 350);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    let live = true;
    (tab === 'activity' ? getActivity(0, q) : getErrors(0, level, q))
      .then((r) => { if (live) { setRows(r); setSays(''); setMore(r.length >= 50); } })
      .catch((e: unknown) => { if (live) { setRows([]); setSays(problemOf(e)); } });
    return () => { live = false; };
  }, [tab, level, q]);
  const loadMore = async () => {
    try {
      const next = await (tab === 'activity' ? getActivity(rows?.length ?? 0, q) : getErrors(rows?.length ?? 0, level, q));
      setRows((r) => [...(r ?? []), ...next]); setMore(next.length >= 50);
    } catch (e) { setSays(problemOf(e)); }
  };
  return (
    <Page title="Logs">
      <Chips>
        <Chip label="Activity" on={tab === 'activity'} onPress={() => { setRows(null); setTab('activity'); }} />
        {isSuper ? <Chip label="Errors" on={tab === 'errors'} onPress={() => { setRows(null); setTab('errors'); }} /> : null}
      </Chips>
      {tab === 'errors' ? <Chips>{['all', 'ERROR', 'CRITICAL'].map((l) => <Chip key={l} label={l === 'all' ? 'All' : l[0] + l.slice(1).toLowerCase()} on={level === l} onPress={() => { setRows(null); setLevel(l); }} />)}</Chips> : null}
      <Field placeholder="Search" value={search} onChangeText={(v) => { setSearch(v); }} autoCapitalize="none" autoCorrect={false} maxLength={60} />
      <Says text={says} />
      {rows === null ? <Note>Looking…</Note> : rows.length === 0 ? <Note>{tab === 'activity' ? 'Nothing recorded yet. Every change staff make shows here.' : 'No errors. Good.'}</Note> : (
        <View style={{ gap: 8 }}>
          {rows.map((r) => 'action' in r ? (
            <Card key={r.id}>
              <Text weight={800} size={13}>{r.action}{r.target ? `: ${r.target}` : ''}</Text>
              <Text color="muted" size={11} weight={600}>{`${r.who} · ${when(r.at)}`}</Text>
            </Card>
          ) : (
            <Card key={r.id} onPress={() => setOpen(open === r.id ? null : r.id)} label={r.message}>
              <Text weight={800} size={12}>{`${r.level} ${r.category}`}</Text>
              <Text size={12} weight={500} lines={open === r.id ? undefined : 2}>{r.message}</Text>
              <Text color="muted" size={11} weight={600}>{when(r.at)}</Text>
            </Card>
          ))}
          {more ? <Button label="Show more" variant="soft" height={42} onPress={loadMore} /> : null}
        </View>
      )}
    </Page>
  );
}
