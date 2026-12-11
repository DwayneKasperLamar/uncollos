import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { Card, Loaded, Page, Pill, Says, SwitchRow, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Field, Note, Text } from '@/components/ui';
import { changeVideo, deleteVideo, getVideos, pickPictures, uploadVideo, type Chosen, type StaffVideo } from '@/lib/staff';

/** Films, from the phone's own gallery to our Cloudinary folder for films. Up to 2 minutes and 200 MB each. */
export default function Videos() {
  const isSuper = useIsSuper();
  const { data, setData, error, reload } = useLoad(getVideos);
  const [file, setFile] = useState<Chosen | null>(null);
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<StaffVideo[]>, ok = ''): Promise<boolean> => {
    setBusy(true); setSays(''); setGood(false);
    let done = false;
    try { setData(await fn()); done = true; if (ok) { setSays(ok); setGood(true); } } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
    return done;
  };
  const choose = async () => {
    setSays('');
    try { const [f] = await pickPictures(false, 'video'); if (f) { setFile(f); if (!title) setTitle(f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 80)); } } catch (e) { setSays(problemOf(e)); }
  };
  return (
    <Page title="Films">
      <Loaded data={data} error={error} reload={reload}>
        {(list) => (
          <View style={{ gap: 12 }}>
            <Card>
              <Text weight={800} size={14}>Add a film</Text>
              <Button label={file ? `Chosen: ${file.name}` : 'Choose a film from this phone'} variant="soft" height={44} disabled={busy} onPress={choose} />
              <Field placeholder="Title" value={title} onChangeText={setTitle} maxLength={80} />
              <Field placeholder="A line about it (optional)" value={about} onChangeText={setAbout} maxLength={400} />
              <Button label={busy ? 'Sending… keep this screen open' : 'Upload film'} disabled={busy || !file || !title.trim()}
                onPress={() => run(() => uploadVideo(file!, title.trim(), about, false), 'Film added. It is switched off until you turn it on.').then((ok) => { if (ok) { setFile(null); setTitle(''); setAbout(''); } })} />
              <Says text={says} good={good} />
            </Card>
            {list.length === 0 ? <Note>No films yet.</Note> : list.map((v) => (
              <Card key={v.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {v.posterUrl ? <Image source={{ uri: v.posterUrl }} style={{ width: 64, height: 64, borderRadius: 12 }} /> : null}
                  <View style={{ flex: 1 }}>
                    <Text weight={800} size={14} lines={1}>{v.title}</Text>
                    <Text color="muted" size={11} weight={600}>{`${v.durationSeconds} s · ${v.megabytes} MB`}</Text>
                  </View>
                  <Pill label={v.published ? 'On' : 'Off'} on={v.published} />
                </View>
                <SwitchRow label="Show in the app" value={v.published} disabled={busy} onChange={(on) => run(() => changeVideo(v.id, { published: on }))} />
                {isSuper ? <Button label="Delete film" variant="line" height={40} disabled={busy}
                  onPress={() => Alert.alert('Delete this film?', 'It is removed from the app and from storage for good.', [{ text: 'Keep it', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteVideo(v.id)) }])} /> : null}
              </Card>
            ))}
          </View>
        )}
      </Loaded>
    </Page>
  );
}
