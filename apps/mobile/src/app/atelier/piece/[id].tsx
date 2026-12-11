import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, Chips, Loaded, Page, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Text, money } from '@/components/ui';
import { changePiece, deletePiece, getAlbums, getEdition, getPieces, setAlbumEdition, type EditionBook, type StaffAlbum, type StaffPiece } from '@/lib/staff';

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

function Editor({ piece, albums }: { piece: StaffPiece; albums: StaffAlbum[] }) {
  const router = useRouter();
  const isSuper = useIsSuper();
  const [now, setNow] = useState(piece);
  const [title, setTitle] = useState(piece.title);
  const [albumId, setAlbumId] = useState(piece.categoryId);
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edition, setEdition] = useState(String(piece.editionSize));
  const [book, setBook] = useState<EditionBook | null>(null);
  const [albumStart, setAlbumStart] = useState('');
  const album = albums.find((a) => a.id === now.categoryId);
  useEffect(() => { getEdition(piece.id).then(setBook).catch(() => {}); }, [piece.id, now.editionSize]);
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
        <Text weight={800} size={13}>Edition</Text>
        <Text color="muted" size={11} weight={500}>How many copies of this piece will ever be sold. 1 is a single release. Each person can own one copy. When the last copy sells, the piece leaves the shop.</Text>
        <Field value={edition} onChangeText={(t) => setEdition(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} accessibilityLabel="Copies in the edition" />
        <Text color="muted" size={12} weight={700}>
          {book ? `${book.sold} sold · ${book.held} being paid for now · ${Math.max(book.editionSize - book.sold, 0)} left${book.soldOut ? ' · sold out, not in the shop' : ''}` : `${now.copiesSold} sold`}
        </Text>
        <Button label="Save edition" disabled={busy || !edition || Number(edition) < 1 || Number(edition) === now.editionSize}
          onPress={() => run(() => changePiece(now.id, { editionSize: Number(edition) }), 'Edition saved.')} />
        {book?.copies.length ? (
          <View style={{ gap: 4, marginTop: 4 }}>
            {book.copies.map((c) => (
              <View key={c.copyNo} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text weight={800} size={12}>{`No. ${c.copyNo}`}</Text>
                <Text color="muted" size={12} weight={600} lines={1} style={{ flex: 1, textAlign: 'right' }}>{`${c.buyer ?? 'Unknown'} · ${c.orderNumber ?? ''} · ${c.soldAt.slice(0, 10)}`}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {album ? (
          <View style={{ gap: 6, marginTop: 8 }}>
            <Text color="muted" size={12} weight={600}>{`New pieces in ${album.name} start with ${album.editionDefault} copies.`}</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Field value={albumStart} onChangeText={(t) => setAlbumStart(t.replace(/\D/g, ''))} placeholder={String(album.editionDefault)} keyboardType="number-pad" maxLength={6} accessibilityLabel="Starting copies for new pieces in this album" /></View>
              <Button label="Set" variant="soft" height={44} disabled={busy || !albumStart || Number(albumStart) < 1} onPress={() => run(() => setAlbumEdition(album.id, Number(albumStart)), 'Album saved. Pieces already in it keep their own number.')} />
            </View>
          </View>
        ) : null}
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
