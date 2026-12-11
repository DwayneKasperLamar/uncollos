import { useEffect, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { BUILT_IN_ROOMS } from '@/components/RoomHero';
import { Card, Chips, Loaded, Page, Pill, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { addBlock, changeBlock, deleteBlock, editBlock, getHome, getPieces, getStaffFurniture, pickPictures, uploadBlockPhoto, type HomeAnswer, type HomeBlockRow } from '@/lib/staff';

const NAMES: Record<string, string> = { banner: 'Slide', film: 'Film banner', products: 'Art row', albums: 'Albums', events: 'Events', words: 'Words', all: 'All art' };
const ADDABLE = ['banner', 'products', 'events', 'words'];
type Opens = { kind: 'none' | 'piece' | 'furniture'; target: string };
type Choice = { id: string; name: string };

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
            <Card>
              <Text weight={800} size={14}>How this page works</Text>
              <Text size={12} weight={500}>{'This is the top of the app\'s Home, in the order below. Buyers always see the art grid after it.\n\n• Slide: a photo that swipes. Slides next to each other turn into one slider. A slide can open an art piece or a product when tapped.\n• Art row: a row of art pieces.\n• Events: your events and their tickets.\n• Words: a headline and a line.\n\nA new block starts switched off. Use the arrows to move it, the switch to show it.'}</Text>
              <Text weight={800} size={13}>Photos that come with the app</Text>
              <Text color="muted" size={11} weight={500}>Buyers see these four until you switch a slide of your own on. Then yours take over.</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {BUILT_IN_ROOMS.map((r, i) => <Image key={i} source={r.src} resizeMode="cover" style={{ flex: 1, height: 70, borderRadius: 10 }} accessibilityLabel="A photo that comes with the app" />)}
              </View>
            </Card>
            <Chips>{ADDABLE.map((k) => <Chip key={k} label={`+ ${NAMES[k]}`} onPress={() => { if (!busy) run(() => addBlock(k)); }} />)}</Chips>
            <Says text={says} />
            {h.blocks.map((b, i) => <Block key={b.id} b={b} first={i === 0} last={i >= h.blocks.length - 2} busy={busy} run={run} />)}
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
  const button = b.settings.button ?? '';
  const saved = (b.settings.opens as Opens | undefined) ?? { kind: 'none', target: '' };
  const [opens, setOpens] = useState<Opens>(saved);
  const isAll = b.kind === 'all';
  const isSlide = b.kind === 'banner';
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text weight={800} size={14} lines={1}>{NAMES[b.kind] ?? b.kind}</Text>
          <Text color="muted" size={11} weight={600} lines={1}>{b.settings.heading || (isAll ? 'Everything, endless' : isSlide && b.imageUrl ? 'Photo only' : '[no heading]')}</Text>
        </View>
        {!isAll ? (
          <>
            <Chip label="▲" onPress={() => { if (!busy && !first) run(() => changeBlock(b.id, { move: 'up' })); }} />
            <Chip label="▼" onPress={() => { if (!busy && !last) run(() => changeBlock(b.id, { move: 'down' })); }} />
          </>
        ) : <Pill label="Always last" />}
      </View>
      {isSlide ? (
        <>
          {b.imageUrl ? <Image source={{ uri: b.imageUrl }} resizeMode="cover" style={{ width: '100%', height: 140, borderRadius: 12 }} accessibilityLabel="The slide photo" /> : null}
          <Button label={b.imageUrl ? 'Change the photo' : 'Add a photo'} variant="soft" height={40} disabled={busy}
            onPress={() => run(async () => { const [f] = await pickPictures(false); if (!f) return getHome(); return uploadBlockPhoto(b.id, f); })} />
        </>
      ) : null}
      {!isAll ? <SwitchRow label="On Home" value={b.published} disabled={busy} onChange={(v) => run(() => changeBlock(b.id, { published: v }))} /> : null}
      {b.problem ? <Text color="muted" size={11} weight={600}>{`Not showing: ${b.problem}`}</Text> : null}
      {!isAll && b.kind !== 'film' ? (
        open ? (
          <View style={{ gap: 8 }}>
            <Field placeholder={isSlide ? 'Words on the photo (optional)' : 'Heading'} value={heading} onChangeText={setHeading} maxLength={80} />
            <Field placeholder="A line under it" value={line} onChangeText={setLine} maxLength={200} />
            {isSlide ? <Picker opens={opens} onChange={setOpens} /> : null}
            <Button label="Save" disabled={busy} onPress={() => run(() => editBlock(b.id, { ...b.settings, heading, line, button: button || (opens.kind !== 'none' ? 'Open' : ''), ...(isSlide ? { opens } : {}) })).then(() => setOpen(false))} />
          </View>
        ) : <Button label={isSlide ? 'Words and where it leads' : 'Edit words'} variant="soft" height={40} onPress={() => setOpen(true)} />
      ) : null}
      {!isAll && isSuper ? (
        <Button label="Delete block" variant="line" height={40} disabled={busy}
          onPress={() => Alert.alert('Delete this block?', 'It leaves the Home page for good.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteBlock(b.id)) }])} />
      ) : null}
    </Card>
  );
}

/** Where a tap on a slide leads: nowhere, an art piece, or a product (furniture). */
function Picker({ opens, onChange }: { opens: Opens; onChange: (o: Opens) => void }) {
  const [art, setArt] = useState<Choice[] | null>(null);
  const [furn, setFurn] = useState<Choice[] | null>(null);
  const [word, setWord] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (opens.kind === 'piece' && !art) getPieces().then((p) => setArt(p.filter((x) => x.kind === 'print' && x.status === 'live').map((x) => ({ id: x.id, name: x.title })))).catch((e) => setProblem(problemOf(e)));
    if (opens.kind === 'furniture' && !furn) getStaffFurniture().then((p) => setFurn(p.items.filter((x) => x.published).map((x) => ({ id: x.id, name: x.name })))).catch((e) => setProblem(problemOf(e)));
  }, [opens.kind, art, furn]);
  const list = opens.kind === 'piece' ? art : opens.kind === 'furniture' ? furn : null;
  const chosen = list?.find((x) => x.id === opens.target);
  const shown = (list ?? []).filter((x) => x.name.toLowerCase().includes(word.trim().toLowerCase())).slice(0, 12);
  return (
    <View style={{ gap: 8 }}>
      <Text weight={800} size={13}>When someone taps it</Text>
      <Chips>
        <Chip label="Nothing" on={opens.kind === 'none'} onPress={() => onChange({ kind: 'none', target: '' })} />
        <Chip label="Opens an art piece" on={opens.kind === 'piece'} onPress={() => onChange({ kind: 'piece', target: '' })} />
        <Chip label="Opens a product" on={opens.kind === 'furniture'} onPress={() => onChange({ kind: 'furniture', target: '' })} />
      </Chips>
      <Says text={problem} />
      {opens.kind !== 'none' ? (
        <>
          <Text size={12} weight={700}>{chosen ? `Chosen: ${chosen.name}` : opens.target ? 'Chosen (not in the list above)' : 'Choose one:'}</Text>
          <Field placeholder="Search by name" value={word} onChangeText={setWord} maxLength={60} />
          {list === null ? <Text color="muted" size={12} weight={500}>Loading…</Text> : shown.length === 0 ? <Text color="muted" size={12} weight={500}>Nothing switched on matches.</Text>
            : shown.map((x) => <Button key={x.id} label={x.name} variant={x.id === opens.target ? 'primary' : 'soft'} height={38} onPress={() => onChange({ ...opens, target: x.id })} />)}
        </>
      ) : null}
    </View>
  );
}
