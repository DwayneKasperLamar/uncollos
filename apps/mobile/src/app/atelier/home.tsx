import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { Card, Chips, Loaded, Page, Pill, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { addBlock, changeBlock, deleteBlock, editBlock, getHome, pickPictures, uploadBlockPhoto, type HomeAnswer, type HomeBlockRow } from '@/lib/staff';

const NAMES: Record<string, string> = { banner: 'Banner', film: 'Film banner', products: 'Products', albums: 'Albums', events: 'Events', words: 'Words', all: 'All art' };
const ADDABLE = ['banner', 'products', 'albums', 'events', 'words'];

export default function HomePage() {
  const { data, setData, error, reload } = useLoad(getHome);
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<HomeAnswer>) => {
    setBusy(true); setSays('');
    try { setData(await fn()); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Home page">
      <Loaded data={data} error={error} reload={reload}>
        {(h) => !h.ready ? <Note>The Home page is not set up yet. The server sets it up when it starts.</Note> : (
          <View style={{ gap: 12 }}>
            <Text color="muted" size={12} weight={500}>This is what buyers see at the top of the app, in this order. A new block starts switched off.</Text>
            <Chips>{ADDABLE.map((k) => <Chip key={k} label={`+ ${NAMES[k]}`} onPress={() => { if (!busy) run(() => addBlock(k)); }} />)}</Chips>
            <Says text={says} />
            {h.blocks.map((b, i) => <Block key={b.id} b={b} first={i === 0} last={i >= h.blocks.length - 2} busy={busy} run={run} />)}
            <Note>A banner takes its own photo. All art always stays last.</Note>
          </View>
        )}
      </Loaded>
    </Page>
  );
}

function Block({ b, first, last, busy, run }: { b: HomeBlockRow; first: boolean; last: boolean; busy: boolean; run: (fn: () => Promise<HomeAnswer>) => Promise<void> }) {
  const isSuper = useIsSuper();
  const [open, setOpen] = useState(false);
  const [heading, setHeading] = useState(b.settings.heading ?? '');
  const [line, setLine] = useState(b.settings.line ?? '');
  const [button, setButton] = useState(b.settings.button ?? '');
  const isAll = b.kind === 'all';
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text weight={800} size={14} lines={1}>{NAMES[b.kind] ?? b.kind}</Text>
          <Text color="muted" size={11} weight={600} lines={1}>{b.settings.heading || (isAll ? 'Everything, endless' : '[no heading]')}</Text>
        </View>
        {!isAll ? (
          <>
            <Chip label="▲" onPress={() => { if (!busy && !first) run(() => changeBlock(b.id, { move: 'up' })); }} />
            <Chip label="▼" onPress={() => { if (!busy && !last) run(() => changeBlock(b.id, { move: 'down' })); }} />
          </>
        ) : <Pill label="Always last" />}
      </View>
      {b.kind === 'banner' ? (
        <>
          {b.imageUrl ? <Image source={{ uri: b.imageUrl }} resizeMode="cover" style={{ width: '100%', height: 140, borderRadius: 12 }} accessibilityLabel="The banner photo" /> : null}
          <Button label={b.imageUrl ? 'Change the photo' : 'Add a photo'} variant="soft" height={40} disabled={busy}
            onPress={() => run(async () => { const [f] = await pickPictures(false); if (!f) return getHome(); return uploadBlockPhoto(b.id, f); })} />
        </>
      ) : null}
      {!isAll ? <SwitchRow label="On Home" value={b.published} disabled={busy} onChange={(v) => run(() => changeBlock(b.id, { published: v }))} /> : null}
      {b.problem ? <Text color="muted" size={11} weight={600}>{`Not showing: ${b.problem}`}</Text> : null}
      {!isAll ? (
        open ? (
          <View style={{ gap: 8 }}>
            <Field placeholder="Heading" value={heading} onChangeText={setHeading} maxLength={80} />
            <Field placeholder="A line under it" value={line} onChangeText={setLine} maxLength={200} />
            <Field placeholder="Button words" value={button} onChangeText={setButton} maxLength={30} />
            <Button label="Save words" disabled={busy} onPress={() => run(() => editBlock(b.id, { ...b.settings, heading, line, button })).then(() => setOpen(false))} />
          </View>
        ) : <Button label="Edit words" variant="soft" height={40} onPress={() => setOpen(true)} />
      ) : null}
      {!isAll && isSuper ? (
        <Button label="Delete block" variant="line" height={40} disabled={busy}
          onPress={() => Alert.alert('Delete this block?', 'It leaves the Home page for good.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteBlock(b.id)) }])} />
      ) : null}
    </Card>
  );
}
