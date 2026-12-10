import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, Chips, Loaded, Page, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Text, money } from '@/components/ui';
import { changePiece, deletePiece, getAlbums, getPieces, type StaffPiece } from '@/lib/staff';

export default function Piece() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useLoad(async () => ({ piece: (await getPieces()).find((p) => p.id === id) ?? null, albums: await getAlbums() }));
  return (
    <Page title="Piece">
      <Loaded data={data} error={error} reload={reload}>
        {(d) => d.piece ? <Editor piece={d.piece} albums={d.albums} /> : <Text color="muted" size={13} weight={600}>That piece is not here any more.</Text>}
      </Loaded>
    </Page>
  );
}

function Editor({ piece, albums }: { piece: StaffPiece; albums: { id: string; name: string }[] }) {
  const router = useRouter();
  const isSuper = useIsSuper();
  const [now, setNow] = useState(piece);
  const [title, setTitle] = useState(piece.title);
  const [albumId, setAlbumId] = useState(piece.categoryId);
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<StaffPiece | unknown>, done: string): Promise<boolean> => {
    setBusy(true); setSays(''); setGood(false);
    let ok = false;
    try { const out = await fn(); if (out && typeof out === 'object' && 'id' in out) setNow(out as StaffPiece); setSays(done); setGood(true); ok = true; } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
    return ok;
  };
  const dirty = title.trim() !== now.title || albumId !== now.categoryId;
  return (
    <View style={{ gap: 12 }}>
      <Image source={now.imageUrl ? { uri: now.imageUrl } : null} contentFit="contain" style={{ height: 220, borderRadius: 16 }} />
      <Card>
        <Text weight={700} size={12} color="muted">Name</Text>
        <Field value={title} onChangeText={setTitle} maxLength={80} />
        <Text weight={700} size={12} color="muted">Album</Text>
        <Chips>{albums.map((a) => <Chip key={a.id} label={a.name} on={albumId === a.id} onPress={() => setAlbumId(a.id)} />)}</Chips>
        <Button label="Save" disabled={busy || !dirty || !title.trim()} onPress={() => run(() => changePiece(now.id, { title: title.trim(), categoryId: albumId }), 'Saved.')} />
      </Card>
      <Card>
        <SwitchRow label="In the app" hint={now.status === 'live' ? 'Buyers can see it.' : 'Hidden from buyers.'} value={now.status === 'live'} disabled={busy}
          onChange={(v) => run(() => changePiece(now.id, { status: v ? 'live' : 'draft' }), v ? 'It is in the app now.' : 'It is hidden now.')} />
        {now.priced === false && now.status === 'live' ? <Text color="muted" size={11} weight={600}>It has no price yet, so buyers will not see it until it has one.</Text> : null}
        <SwitchRow label="Already has a frame" hint="The picture shows its own frame, so the app adds none." value={now.framed} disabled={busy}
          onChange={(v) => run(() => changePiece(now.id, { framed: v }), 'Saved.')} />
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text weight={700} size={13}>Price</Text>
          <Text weight={800} size={13}>{now.fromPrice ? `from ${money(now.fromPrice)}` : 'No price yet'}</Text>
        </View>
        <Text color="muted" size={11} weight={500}>{isSuper ? 'Prices are set by size in Prices.' : 'Only a super admin can set prices.'}</Text>
      </Card>
      <Says text={says} good={good} />
      {isSuper ? (
        <Button label="Delete this piece" variant="line" height={44} disabled={busy}
          onPress={() => Alert.alert('Delete this piece?', 'It is gone for good, with its prices and its pictures. Hide it instead to keep it.', [
            { text: 'Keep it', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => run(() => deletePiece(now.id), 'Deleted.').then((ok) => { if (ok) router.back(); }) },
          ])} />
      ) : null}
    </View>
  );
}
