import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text } from '@/components/ui';
import { getCertificate, type Certificate } from '@/lib/me';
import { useTheme } from '@/lib/theme';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function facts(c: Certificate): [string, string][] {
  const rows: [string, string][] = [['Artist', c.artist]];
  if (c.kind === 'print') {
    if (c.madeOn) rows.push(['Made', day(c.madeOn)]);
    rows.push(['Kind', 'Print, no frame']);
  } else if (c.kind === 'void') {
    rows.push(['Status', 'The order for this was cancelled']);
  } else {
    if (c.copyNo) rows.push(['Copy', c.editionSize === 1 ? 'Single release' : `No. ${c.copyNo} of ${c.editionSize}`]);
    if (c.storeName) rows.push(['Held by', [c.storeName, c.storeCity].filter(Boolean).join(', ')], ['Owner', 'Not sold yet']);
    else rows.push(['Sold', c.soldOn ? day(c.soldOn) : 'Yes'], ['Owner', c.owner ?? 'Private collector']);
  }
  return rows;
}

/** What a scanned sticker says, inside the app. Anyone may open it, signed in or not. */
export default function CertificateScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { c } = useTheme();
  const [answer, setAnswer] = useState<{ code: string; found: Certificate | null; failed: boolean } | null>(null);
  const load = useCallback(() => {
    getCertificate(code).then((found) => setAnswer({ code, found, failed: false })).catch(() => setAnswer({ code, found: null, failed: true }));
  }, [code]);
  useEffect(load, [load]);
  const now = answer?.code === code ? answer : null;
  const cert = now?.found;

  return (
    <Screen>
      <SubHeader title="Certificate" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12 }} showsVerticalScrollIndicator={false}>
        {!now ? (
          <Text color="muted" size={13}>Checking…</Text>
        ) : !cert ? (
          <View style={{ alignItems: 'center', gap: 8, paddingTop: 60, paddingHorizontal: 30 }}>
            <Text weight={800} size={16} align="center">{now.failed ? 'We could not check this' : 'We do not know this code'}</Text>
            <Text color="muted" size={12} weight={500} align="center">{now.failed ? 'Check your connection and try again.' : 'It was not made by Uncollos, or it was typed wrongly.'}</Text>
            {now.failed ? <Button label="Try again" variant="soft" height={42} onPress={load} style={{ paddingHorizontal: 28 }} /> : null}
          </View>
        ) : (
          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 10 }}>
            <Text weight={800} size={11} color="muted">{cert.kind === 'void' ? 'CANCELLED' : 'REAL COPY'}</Text>
            {cert.imageUrl ? <Image source={{ uri: cert.imageUrl }} contentFit="contain" style={{ height: 300, borderRadius: 12 }} /> : null}
            <Text weight={900} size={22}>{cert.title}</Text>
            {facts(cert).map(([k, v]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 9 }}>
                <Text color="muted" size={13} weight={600}>{k}</Text>
                <Text size={13} weight={800} align="right" style={{ flexShrink: 1 }}>{v}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
