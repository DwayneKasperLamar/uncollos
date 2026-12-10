import { useState } from 'react';
import { Linking, View } from 'react-native';
import { File } from 'expo-file-system';
import * as WebBrowser from 'expo-web-browser';
import { Card, Chips, Loaded, Page, Pill, Says, SwitchRow, problemOf, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { getAlbums, makeAlbum, uploadPiece, type Chosen } from '@/lib/staff';

type Item = Chosen & { state: 'waiting' | 'sending' | 'added' | 'failed'; says?: string };

/** "IMG_8841.jpg" becomes "IMG_8841": the name is only a start; the computer Atelier can have AI name it. */
const titleOf = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Untitled';

export default function Add() {
  const { data, error, reload } = useLoad(getAlbums);
  const [albumId, setAlbumId] = useState('');
  const [newAlbum, setNewAlbum] = useState('');
  const [framed, setFramed] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);

  const choose = async () => {
    setSays('');
    try {
      const picked = await File.pickFileAsync({ multipleFiles: true, mimeTypes: ['image/*'] });
      if (picked.canceled) return;
      setItems((old) => [...old, ...picked.result.map((f): Item => ({ uri: f.uri, name: f.name || 'picture.jpg', type: f.type || 'image/jpeg', state: 'waiting' }))]);
    } catch (e) {
      // The phone's chooser would not open: say so, and offer the computer Atelier in the phone's browser instead.
      setBroken(true);
      setSays(`The phone would not open its picture chooser. ${problemOf(e, '')}`.trim());
    }
  };

  const send = async () => {
    setSays(''); setBusy(true);
    let album = albumId;
    try {
      if (!album) {
        const name = newAlbum.trim();
        if (!name) throw new Error('Choose an album, or type a name for a new one.');
        album = (await makeAlbum(name)).id;
        setAlbumId(album); setNewAlbum('');
        reload();
      }
      for (let i = 0; i < items.length; i++) {
        if (items[i].state === 'added') continue;
        setItems((o) => o.map((x, k) => (k === i ? { ...x, state: 'sending', says: undefined } : x)));
        try {
          await uploadPiece(items[i], album, titleOf(items[i].name), framed);
          setItems((o) => o.map((x, k) => (k === i ? { ...x, state: 'added' } : x)));
        } catch (e) {
          setItems((o) => o.map((x, k) => (k === i ? { ...x, state: 'failed', says: problemOf(e) } : x)));
        }
      }
    } catch (e) {
      setSays(problemOf(e));
    }
    setBusy(false);
  };

  const left = items.filter((i) => i.state !== 'added').length;
  return (
    <Page title="Add pictures">
      <Loaded data={data} error={error} reload={reload}>
        {(albums) => (
          <View style={{ gap: 12 }}>
            <Card>
              <Text weight={700} size={12} color="muted">Album</Text>
              <Chips>{albums.map((a) => <Chip key={a.id} label={a.name} on={albumId === a.id} onPress={() => setAlbumId(albumId === a.id ? '' : a.id)} />)}</Chips>
              {!albumId ? <Field placeholder="Or a new album's name" value={newAlbum} onChangeText={setNewAlbum} maxLength={60} /> : null}
              <SwitchRow label="These pictures already have a frame" hint="The app then shows them as they are and adds no frame." value={framed} onChange={setFramed} />
            </Card>
            <Button label={items.length ? 'Choose more pictures' : 'Choose pictures from this phone'} variant="soft" disabled={busy} onPress={choose} />
            {items.map((it, i) => (
              <View key={`${it.uri}${i}`} style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text size={13} weight={700} lines={1} style={{ flex: 1 }}>{it.name}</Text>
                  <Pill label={it.state === 'added' ? 'Added' : it.state === 'sending' ? 'Sending' : it.state === 'failed' ? 'Did not go' : 'Waiting'} on={it.state === 'added'} />
                </View>
                {it.says ? <Says text={it.says} /> : null}
              </View>
            ))}
            <Says text={says} />
            {items.length > 0 ? <Button label={busy ? 'Sending…' : left ? `Add ${left} ${left === 1 ? 'picture' : 'pictures'}` : 'All added'} disabled={busy || left === 0} onPress={send} /> : null}
            {broken ? <Button label="Open the computer Atelier here" variant="line" height={44} onPress={() => { WebBrowser.openBrowserAsync(`${process.env.EXPO_PUBLIC_API_BASE_URL ?? ''}/atelier`).catch(() => Linking.openURL(`${process.env.EXPO_PUBLIC_API_BASE_URL ?? ''}/atelier`)); }} /> : null}
            <Note>New pictures start hidden, with their file name as the name. Give them a name, a price and switch them on in Pieces. The original is kept for printing.</Note>
          </View>
        )}
      </Loaded>
    </Page>
  );
}
