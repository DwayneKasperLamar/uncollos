import { Image, View } from 'react-native';
import { Card, Loaded, Page, Pill, useLoad } from '@/components/StaffUI';
import { Note, Text } from '@/components/ui';
import { getMyClaims } from '@/lib/claims';
import { useTheme } from '@/lib/theme';

/** The pieces a person has claimed and where each stands. There are no amounts here: what a claimant is paid is agreed with them in
 *  writing. Earnings and payouts are not built yet and say so. */
export default function Claims() {
  const { c } = useTheme();
  const { data, error, reload } = useLoad(getMyClaims);
  return (
    <Page title="Royalties">
      <Loaded data={data} error={error} reload={reload}>
        {(list) => (
          <View style={{ gap: 12 }}>
            <Note>If you made a picture that Uncollos frames, you can claim it from the piece page (Is this yours?). We read your documents by hand. If we accept, we contact you to agree together what happens next, in writing.</Note>
            {list.length === 0 ? <Note>You have not claimed any piece.</Note> : list.map((k) => (
              <Card key={k.id}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  {k.imageUrl ? <Image source={{ uri: k.imageUrl }} resizeMode="cover" style={{ width: 46, height: 58, borderRadius: 8, backgroundColor: c.soft }} accessibilityLabel={k.pieceTitle} /> : <View style={{ width: 46, height: 58, borderRadius: 8, backgroundColor: c.soft }} />}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text weight={800} size={14} lines={2}>{k.pieceTitle}</Text>
                    <Pill label={k.statusWords} on={k.status === 'accepted' || k.status === 'agreed'} />
                  </View>
                </View>
                {k.outcomeWords ? <Text size={13} weight={600}>{k.outcomeWords}</Text> : null}
                {k.note ? <Text color="muted" size={12} weight={500}>{k.note}</Text> : null}
              </Card>
            ))}
            <Note>Earnings and payouts · Soon. Until they are built, anything agreed with you is paid by hand and written down.</Note>
          </View>
        )}
      </Loaded>
    </Page>
  );
}
