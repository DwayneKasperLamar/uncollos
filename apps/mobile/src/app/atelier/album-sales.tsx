import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Card, Chips, Loaded, Page, Pill, Says, problemOf, useIsSuper, useLoad } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text, money } from '@/components/ui';
import { cancelAlbumSale, deliverAlbum, getAlbumSales, quoteAlbum, type AlbumSale } from '@/lib/staff';

/** Albums that partner stores asked for. Set the price and the store pays with Paystack in the app; the pieces then go to the store by themselves. If you were paid another way, use Paid and delivered. */
export default function AlbumSales() {
  const isSuper = useIsSuper();
  const { data, setData, reload, error } = useLoad(getAlbumSales);
  const [tab, setTab] = useState<'requested' | 'delivered'>('requested');
  const [price, setPrice] = useState<Record<string, string>>({});
  const [says, setSays] = useState('');
  const [good, setGood] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!isSuper) return <Page title="Album sales"><Note>Only a super admin can see or settle album sales.</Note></Page>;
  const quote = async (s: AlbumSale) => {
    const p = Number((price[s.id] ?? '').replace(/[^0-9]/g, ''));
    setBusy(true); setSays(''); setGood(false);
    try { setData(await quoteAlbum(s.id, p)); setSays(`Price set. ${s.storeName} has been told and can pay now.`); setGood(true); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  const deliver = async (s: AlbumSale) => {
    const p = Number((price[s.id] ?? '').replace(/[^0-9]/g, ''));
    setBusy(true); setSays(''); setGood(false);
    try {
      const r = await deliverAlbum(s.id, p);
      setSays(`${r.given} ${r.given === 1 ? 'piece' : 'pieces'} given to ${s.storeName}.${r.skipped.length ? ` No copy left of: ${r.skipped.join(', ')}.` : ''}`); setGood(true);
      setData(await getAlbumSales());
    } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Album sales">
      <Loaded data={data} error={error} reload={reload}>
        {(list) => {
          const shown = list.filter((s) => (tab === 'requested' ? s.status === 'requested' : s.status !== 'requested'));
          return (
            <View style={{ gap: 12 }}>
              <Chips>
                <Chip label={`Asked ${list.filter((s) => s.status === 'requested').length}`} on={tab === 'requested'} onPress={() => setTab('requested')} />
                <Chip label="Done" on={tab === 'delivered'} onPress={() => setTab('delivered')} />
              </Chips>
              <Says text={says} good={good} />
              {shown.length === 0 ? <Note>{tab === 'requested' ? 'No store is asking for an album.' : 'Nothing delivered yet.'}</Note> : shown.map((s) => (
                <Card key={s.id}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text weight={800} size={14} lines={1}>{s.album}</Text>
                      <Text color="muted" size={11} weight={600}>{`${s.storeName} · ${s.pieces} ${s.pieces === 1 ? 'piece' : 'pieces'}`}</Text>
                    </View>
                    <Pill label={s.status === 'delivered' ? 'Delivered' : s.status === 'cancelled' ? 'Cancelled' : 'Asked'} on={s.status === 'delivered'} />
                  </View>
                  {s.status === 'delivered' && s.price != null ? <Text color="muted" size={12} weight={600}>{`Price agreed: ${money(s.price)}`}</Text> : null}
                  {s.status === 'requested' ? (
                    <>
                      {s.price != null ? <Text color="muted" size={12} weight={600}>{`Price set: ${money(s.price)}. Waiting for the store to pay.`}</Text> : null}
                      <Field placeholder={s.price != null ? 'Change the price, in ₦' : 'Price, in ₦'} value={price[s.id] ?? ''} onChangeText={(v) => setPrice((p) => ({ ...p, [s.id]: v }))} keyboardType="number-pad" maxLength={10} />
                      <Button label={s.price != null ? 'Change price' : 'Set price for Paystack'} variant="soft" height={44} disabled={busy || !(price[s.id] ?? '').replace(/[^0-9]/g, '')} onPress={() => quote(s)} />
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Button label="Paid and delivered" height={44} style={{ flex: 1 }} disabled={busy || !(price[s.id] ?? '').replace(/[^0-9]/g, '')}
                          onPress={() => Alert.alert('Give the pieces to the store?', `${s.storeName} gets one copy of every piece in ${s.album}. This takes those copies out of each edition.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Give them', onPress: () => deliver(s) }])} />
                        <Button label="Cancel" variant="line" height={44} disabled={busy} onPress={async () => { setBusy(true); try { setData(await cancelAlbumSale(s.id)); } catch (e) { setSays(problemOf(e)); } setBusy(false); }} />
                      </View>
                    </>
                  ) : null}
                </Card>
              ))}
            </View>
          );
        }}
      </Loaded>
    </Page>
  );
}
