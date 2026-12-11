import { useState } from 'react';
import { Alert, Image, Linking, Pressable, View } from 'react-native';
import { Card, Chips, Loaded, Page, Pill, Says, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { decideStore, getStoreList, type StoreList } from '@/lib/staff';
import type { StoreInfo } from '@/lib/stores';

/** Stores that applied in the app. A super admin approves one and it becomes a partner (it can then ask for albums), or declines it with a reason. */
export default function Stores() {
  const isSuper = useIsSuper();
  const { data, setData, error, reload } = useLoad(getStoreList);
  const [tab, setTab] = useState<'waiting' | 'partners' | 'declined'>('waiting');
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [says, setSays] = useState('');
  const [busy, setBusy] = useState(false);
  if (!isSuper) return <Page title="Stores"><Note>Only a super admin can see or decide on stores.</Note></Page>;
  const decide = async (s: StoreInfo, decision: 'approve' | 'decline') => {
    setBusy(true); setSays('');
    try { setData(await decideStore(s.id, decision, reason)); setOpen(null); setReason(''); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Stores">
      <Loaded data={data} error={error} reload={reload}>
        {(d: StoreList) => !d.ready ? <Note>Stores are not set up yet. The server sets them up when it starts.</Note> : (
          <View style={{ gap: 12 }}>
            <Chips>
              <Chip label={`Waiting ${d.waiting.length}`} on={tab === 'waiting'} onPress={() => setTab('waiting')} />
              <Chip label={`Partners ${d.partners.length}`} on={tab === 'partners'} onPress={() => setTab('partners')} />
              <Chip label={`Declined ${d.declined.length}`} on={tab === 'declined'} onPress={() => setTab('declined')} />
            </Chips>
            <Says text={says} />
            {d[tab].length === 0 ? <Note>{tab === 'waiting' ? 'No applications waiting.' : tab === 'partners' ? 'No partner stores yet.' : 'Nobody declined.'}</Note> : d[tab].map((s) => (
              <Card key={s.id} onPress={() => setOpen(open === s.id ? null : s.id)} label={s.name}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text weight={800} size={14} lines={1}>{s.name}</Text>
                    <Text color="muted" size={11} weight={600}>{`${s.city}, ${s.state}`}</Text>
                  </View>
                  <Pill label={s.status === 'partner' ? 'Partner' : s.status === 'waiting' ? 'Waiting' : 'Declined'} on={s.status === 'partner'} />
                </View>
                {open === s.id ? (
                  <View style={{ gap: 6 }}>
                    <Text size={12} weight={600}>{`Contact: ${s.contactName}`}</Text>
                    <Text size={12} weight={600}>{`Phone: ${s.phone}`}</Text>
                    {s.email ? <Text size={12} weight={600}>{`Email: ${s.email}`}</Text> : null}
                    <Text size={12} weight={600}>{`${s.street}, ${s.city}, ${s.state}`}</Text>
                    {s.goods ? <Text size={12} weight={600}>{`Sells: ${s.goods}`}</Text> : null}
                    {s.photoUrl ? <Image source={{ uri: s.photoUrl }} resizeMode="cover" style={{ width: '100%', height: 180, borderRadius: 12 }} accessibilityLabel="Outside of the store" /> : null}
                    {s.paperworkUrl ? <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(s.paperworkUrl ?? "").catch(() => {})}><Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>Open the paperwork</Text></Pressable> : <Text color="muted" size={12} weight={500}>No paperwork sent.</Text>}
                    {s.lat != null && s.lng != null ? <Pressable accessibilityRole="link" hitSlop={8} onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`).catch(() => {})}><Text weight={800} size={12} style={{ textDecorationLine: 'underline' }}>See on the map</Text></Pressable> : null}
                    {s.note ? <Text color="muted" size={12} weight={500}>{s.note}</Text> : null}
                    {s.declineReason ? <Text color="muted" size={12} weight={500}>{`Reason: ${s.declineReason}`}</Text> : null}
                    {s.status !== 'partner' ? <Button label="Approve as partner" height={44} disabled={busy} onPress={() => Alert.alert(`Approve ${s.name}?`, 'It becomes a partner and can ask to buy albums.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Approve', onPress: () => decide(s, 'approve') }])} /> : null}
                    {s.status === 'waiting' ? (
                      <>
                        <Field placeholder="Why not (the store sees this)" value={reason} onChangeText={setReason} maxLength={300} />
                        <Button label="Not now" variant="soft" height={44} disabled={busy} onPress={() => decide(s, 'decline')} />
                      </>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        )}
      </Loaded>
    </Page>
  );
}
