import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, Says, problemOf } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { reasonWords, reportPiece, type Reason } from '@/lib/claims';

/** "Report this piece": anything that should not be in the shop. A person at Uncollos reads every report and can hide the piece at once. */
export default function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const [done, setDone] = useState(false);
  const send = async () => {
    if (!reason) return;
    setBusy(true); setSays('');
    try { await reportPiece(String(id), reason, details.trim()); setDone(true); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Report this piece">
      {done ? (
        <View style={{ gap: 12 }}>
          <Note>Thank you. A person at Uncollos reads every report. If the piece should not be here we take it down.</Note>
          <Button label="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Text weight={800} size={13}>What is wrong?</Text>
          <View style={{ gap: 8 }}>
            {(Object.keys(reasonWords) as Reason[]).map((r) => <Chip key={r} label={reasonWords[r]} on={reason === r} onPress={() => setReason(r)} />)}
          </View>
          {reason === 'mine' ? <Note>If you made this picture, you can also claim it, with documents, from the piece page (Is this yours?).</Note> : null}
          <Field placeholder="Tell us more, if you can" value={details} onChangeText={setDetails} maxLength={800} multiline />
          <Says text={says} />
          <Button label={busy ? 'Sending…' : 'Send report'} disabled={!reason || busy} onPress={send} />
        </View>
      )}
    </Page>
  );
}
