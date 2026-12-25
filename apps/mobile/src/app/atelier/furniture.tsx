import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { Card, Loaded, Page, Pill, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text, money } from '@/components/ui';
import { addFurniture, uploadFurniturePicture as sendPicture, type Chosen, deleteFurniture, deleteFurniturePicture, editFurniture, getStaffFurniture, pickPictures, switchFurniture, uploadFurniturePicture, type FurnitureForm, type FurniturePage, type StaffFurniture } from '@/lib/staff';

const EMPTY: FurnitureForm = { name: '', category: 'Other', price: 0, widthIn: 0, depthIn: 0, heightIn: 0, colours: [], about: '', madeToOrder: false, stock: 1 };

/** Furniture on the phone: details, pictures (kept in our Cloudinary folder for furniture), and on or off. Sizes are in inches. */
export default function Furniture() {
  const { data, setData, error, reload } = useLoad(getStaffFurniture);
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const run = async (fn: () => Promise<FurniturePage | { id: string }>, after?: () => void) => {
    setBusy(true); setSays('');
    try { const r = await fn(); if ('items' in r) setData(r); else setData(await getStaffFurniture()); after?.(); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Furniture">
      <Loaded data={data} error={error} reload={reload}>
        {(page) => !page.ready ? <Note>Furniture is not set up yet. The server sets it up when it starts.</Note> : (
          <View style={{ gap: 12 }}>
            <Note>Add a piece, then its pictures, then switch it on. A piece needs a picture before it can be on.</Note>
            <Says text={says} />
            {open === 'new'
              ? <Editor initial={EMPTY} withPictures busy={busy} onCancel={() => setOpen(null)}
                onSave={(f, files) => run(async () => { const made = await addFurniture(f); for (const file of files ?? []) await sendPicture(made.id, file); return made; }, () => setOpen(null))} />
              : <Button label="+ New piece" onPress={() => setOpen('new')} />}
            {page.items.length === 0 ? <Note>No furniture yet.</Note> : page.items.map((p) => <Item key={p.id} p={p} open={open === p.id} setOpen={(v) => setOpen(v ? p.id : null)} busy={busy} run={run} />)}
          </View>
        )}
      </Loaded>
    </Page>
  );
}

function Item({ p, open, setOpen, busy, run }: { p: StaffFurniture; open: boolean; setOpen: (v: boolean) => void; busy: boolean; run: (fn: () => Promise<FurniturePage>, after?: () => void) => Promise<void> }) {
  const isSuper = useIsSuper();
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {p.pictures[0] ? <Image source={{ uri: p.pictures[0].imageUrl }} style={{ width: 54, height: 54, borderRadius: 12 }} /> : <View style={{ width: 54, height: 54, borderRadius: 12 }} />}
        <View style={{ flex: 1 }}>
          <Text weight={800} size={14} lines={1}>{p.name}</Text>
          <Text color="muted" size={11} weight={600} lines={1}>{`${p.price > 0 ? money(p.price) : 'Asking price'} · ${p.madeToOrder ? 'Made to order' : `${p.stock} in stock`}`}</Text>
        </View>
        <Pill label={p.published ? 'On' : 'Off'} on={p.published} />
      </View>
      <SwitchRow label="Show in the app" value={p.published} disabled={busy} onChange={(v) => run(() => switchFurniture(p.id, v))} />
      {open ? (
        <>
          <Editor initial={{ name: p.name, category: p.category, price: p.price, widthIn: p.widthIn, depthIn: p.depthIn, heightIn: p.heightIn, colours: p.colours, about: p.about, madeToOrder: p.madeToOrder, stock: p.stock }}
            busy={busy} onCancel={() => setOpen(false)} onSave={(f) => run(() => editFurniture(p.id, f), () => setOpen(false))} />
          <Text weight={800} size={13}>Pictures</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {p.pictures.map((pic) => (
              <View key={pic.id} style={{ gap: 4 }}>
                <Image source={{ uri: pic.imageUrl }} style={{ width: 84, height: 84, borderRadius: 12 }} />
                <Button label="Remove" variant="line" height={30} disabled={busy} onPress={() => run(() => deleteFurniturePicture(p.id, pic.id))} />
              </View>
            ))}
          </View>
          <Button label="Add pictures" variant="soft" height={42} disabled={busy}
            onPress={() => run(async () => { const files = await pickPictures(true); let last: FurniturePage | null = null; for (const f of files) last = await uploadFurniturePicture(p.id, f); return last ?? (await getStaffFurniture()); })} />
          {isSuper ? <Button label="Delete piece" variant="line" height={40} disabled={busy}
            onPress={() => Alert.alert('Delete this piece?', 'It and its pictures go for good.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteFurniture(p.id)) }])} /> : null}
        </>
      ) : <Button label="Edit and pictures" variant="soft" height={42} onPress={() => setOpen(true)} />}
    </Card>
  );
}

function Editor({ initial, busy, withPictures, onSave, onCancel }: { initial: FurnitureForm; busy: boolean; withPictures?: boolean; onSave: (f: FurnitureForm, files?: Chosen[]) => void; onCancel: () => void }) {
  const [f, setF] = useState(initial);
  const [files, setFiles] = useState<Chosen[]>([]);
  const [problem, setProblem] = useState('');
  const [text, setText] = useState({ price: initial.price ? String(initial.price) : '', w: initial.widthIn ? String(initial.widthIn) : '', d: initial.depthIn ? String(initial.depthIn) : '', h: initial.heightIn ? String(initial.heightIn) : '', stock: String(initial.stock) });
  const t = (k: keyof typeof text) => (v: string) => setText((o) => ({ ...o, [k]: v.replace(/[^0-9.]/g, '') }));
  const ok = f.name.trim() && Number(text.price) > 0 && Number(text.w) > 0 && Number(text.d) > 0 && Number(text.h) > 0;
  return (
    <View style={{ gap: 8 }}>
      <Field placeholder="Name" value={f.name} onChangeText={(name) => setF((o) => ({ ...o, name }))} maxLength={80} />
      <Field placeholder="Kind (Chair, Table, Sofa…)" value={f.category} onChangeText={(category) => setF((o) => ({ ...o, category }))} maxLength={40} />
      <Field placeholder="Price in ₦" value={text.price} onChangeText={t('price')} keyboardType="number-pad" maxLength={10} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Field placeholder="Width in" value={text.w} onChangeText={t('w')} keyboardType="decimal-pad" maxLength={6} /></View>
        <View style={{ flex: 1 }}><Field placeholder="Depth in" value={text.d} onChangeText={t('d')} keyboardType="decimal-pad" maxLength={6} /></View>
        <View style={{ flex: 1 }}><Field placeholder="Height in" value={text.h} onChangeText={t('h')} keyboardType="decimal-pad" maxLength={6} /></View>
      </View>
      <Field placeholder="A few words about it" value={f.about} onChangeText={(about) => setF((o) => ({ ...o, about }))} maxLength={600} multiline style={{ height: 90, paddingTop: 14, textAlignVertical: 'top' }} />
      <SwitchRow label="Made to order" hint="Never runs out" value={f.madeToOrder} onChange={(madeToOrder) => setF((o) => ({ ...o, madeToOrder }))} />
      {f.madeToOrder ? null : <Field placeholder="How many in stock" value={text.stock} onChangeText={t('stock')} keyboardType="number-pad" maxLength={6} />}
      {withPictures ? (
        <>
          <Button label={files.length ? `${files.length} ${files.length === 1 ? 'picture' : 'pictures'} chosen. Choose more` : 'Choose pictures'} variant="soft" height={42} disabled={busy}
            onPress={async () => { setProblem(''); try { const more = await pickPictures(true); setFiles((o) => [...o, ...more]); } catch (e) { setProblem(problemOf(e)); } }} />
          <Says text={problem} />
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={withPictures ? 'Save and upload' : 'Save'} style={{ flex: 1 }} height={44} disabled={busy || !ok}
          onPress={() => onSave({ ...f, price: Number(text.price), widthIn: Number(text.w), depthIn: Number(text.d), heightIn: Number(text.h), stock: f.madeToOrder ? 0 : Number(text.stock || 0) }, files)} />
        <Button label="Close" variant="line" style={{ flex: 1 }} height={44} onPress={onCancel} />
      </View>
    </View>
  );
}
