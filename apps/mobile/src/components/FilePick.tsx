// Choosing a photo or a paper on the phone and sending it to the server, for a store's application and its products.
import { useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { File } from 'expo-file-system';
import { Says, problemOf } from './StaffUI';
import { Button, Text } from './ui';
import { uploadStoreFile } from '@/lib/stores';
import { useTheme } from '@/lib/theme';

/** One file picker. `value` is the link the server gave back. For paperwork a PDF is allowed and no preview is drawn. */
export function FilePick({ label, kind, value, onChange, hint, optional }: { label: string; kind: 'photo' | 'paperwork' | 'product'; value: string; onChange: (url: string) => void; hint?: string; optional?: boolean }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const paper = kind === 'paperwork';
  const choose = async () => {
    setSays('');
    try {
      const picked = await File.pickFileAsync({ multipleFiles: false, mimeTypes: paper ? ['image/*', 'application/pdf'] : ['image/*'] });
      if (picked.canceled) return;
      const f = picked.result;
      setBusy(true);
      const done = await uploadStoreFile(kind, { uri: f.uri, name: f.name || (paper ? 'paper.pdf' : 'photo.jpg'), type: f.type || (paper ? 'application/pdf' : 'image/jpeg') });
      onChange(done.url);
    } catch (e) {
      setSays(problemOf(e, 'The phone would not open its file chooser.'));
    }
    setBusy(false);
  };
  return (
    <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 12, gap: 8 }}>
      <Text weight={800} size={13}>{label}{optional ? ' (optional)' : ''}</Text>
      {hint ? <Text color="muted" size={11} weight={500}>{hint}</Text> : null}
      {value && !paper ? <Image source={{ uri: value }} resizeMode="cover" style={{ width: '100%', height: 150, borderRadius: 12, backgroundColor: c.card }} accessibilityLabel={label} /> : null}
      {value && paper ? <Text size={12} weight={700} color="good">Added</Text> : null}
      {busy ? <ActivityIndicator /> : <Button label={value ? 'Choose a different one' : paper ? 'Choose a file' : 'Choose a photo'} variant="soft" height={42} onPress={choose} />}
      <Says text={says} />
    </View>
  );
}
