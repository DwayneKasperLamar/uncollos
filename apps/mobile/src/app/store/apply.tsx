import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { STATES } from '@/components/AddressForm';
import { FilePick } from '@/components/FilePick';
import { Page, Says, problemOf } from '@/components/StaffUI';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { findMe } from '@/lib/location';
import { applyAsStore } from '@/lib/stores';
import { useTheme } from '@/lib/theme';

const GOODS = ['Art and frames', 'Furniture', 'Home decor', 'Gifts', 'Office supplies', 'Other'];

/** A shop asks to become a partner. Nothing is promised: a person at Uncollos decides, and the answer shows on the next screen. */
export default function Apply() {
  const router = useRouter();
  const { c } = useTheme();
  const [f, setF] = useState({ name: '', contactName: '', phone: '', street: '', city: '', state: '', note: '', photoUrl: '', paperworkUrl: '' });
  const [goods, setGoods] = useState<string[]>([]);
  const [more, setMore] = useState('');
  const [where, setWhere] = useState<{ lat: number; lng: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const goodsText = [...goods, ...(more.trim() ? [more.trim()] : [])].join(', ');
  const ready = !!(f.name.trim() && f.contactName.trim() && f.phone.trim() && f.street.trim() && f.city.trim() && f.state && f.photoUrl && goodsText);
  const locate = async () => {
    setSays('');
    const here = await findMe();
    if (here) setWhere(here); else setSays('We could not get your location. Allow it for Uncollos in your phone settings, or skip this and add it later.');
  };
  const send = async () => {
    setBusy(true); setSays('');
    try { await applyAsStore({ ...f, goods: goodsText, lat: where?.lat ?? null, lng: where?.lng ?? null }); router.replace('/store' as Href); } catch (e) { setSays(problemOf(e)); }
    setBusy(false);
  };
  return (
    <Page title="Partner store">
      <Note>Partner stores buy whole albums from us and sell the pieces in their own shop, at their own prices. They can also list their own goods in the app. Tell us about your store.</Note>
      <Field placeholder="Store name" value={f.name} onChangeText={(name) => set({ name })} maxLength={80} />
      <Field placeholder="Contact person" value={f.contactName} onChangeText={(contactName) => set({ contactName })} maxLength={80} />
      <Field placeholder="Phone number" value={f.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" maxLength={30} />
      <Field placeholder="Store street address" value={f.street} onChangeText={(street) => set({ street })} maxLength={160} />
      <Field placeholder="City or town" value={f.city} onChangeText={(city) => set({ city })} maxLength={60} />
      <Pressable accessibilityRole="button" accessibilityLabel={f.state ? `State: ${f.state}. Change` : 'Choose the state'} onPress={() => setPicking((p) => !p)}
        style={{ height: 52, borderRadius: 16, paddingHorizontal: 16, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text size={14} weight={600} color={f.state ? 'ink' : 'muted'}>{f.state || 'State'}</Text>
        <Text size={11} weight={800}>{picking ? 'Close' : f.state ? 'Change' : 'Choose'}</Text>
      </Pressable>
      {picking ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{STATES.map((s) => <Chip key={s} label={s} on={f.state === s} onPress={() => { set({ state: s }); setPicking(false); }} />)}</View> : null}

      <Text weight={800} size={13} style={{ marginTop: 4 }}>What kind of goods do you sell?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{GOODS.map((g) => <Chip key={g} label={g} on={goods.includes(g)} onPress={() => setGoods((x) => (x.includes(g) ? x.filter((y) => y !== g) : [...x, g]))} />)}</View>
      <Field placeholder="Anything else you sell (optional)" value={more} onChangeText={setMore} maxLength={80} />

      <FilePick label="A photo of the outside of your store" kind="photo" value={f.photoUrl} onChange={(photoUrl) => set({ photoUrl })} hint="So customers and we know it is the right place. Required." />
      <FilePick label="Business papers" kind="paperwork" optional value={f.paperworkUrl} onChange={(paperworkUrl) => set({ paperworkUrl })} hint="For example your business registration. A photo or a PDF." />

      <View style={{ backgroundColor: c.soft, borderRadius: 16, padding: 12, gap: 8 }}>
        <Text weight={800} size={13}>Where your store is (optional)</Text>
        <Text color="muted" size={11} weight={500}>Stand in your shop and tap this. Customers near you can then find you. You can also do it later from My store.</Text>
        {where ? <Text size={12} weight={700} color="good">Location saved</Text> : null}
        <Button label={where ? 'Use my location again' : 'Use my location'} variant="soft" height={42} onPress={locate} />
      </View>

      <Field placeholder="A few words about the store (optional)" value={f.note} onChangeText={(note) => set({ note })} maxLength={500} multiline style={{ height: 90, paddingTop: 14, textAlignVertical: 'top' }} />
      <Says text={says} />
      <Button label={busy ? 'Sending…' : 'Send application'} disabled={!ready || busy} onPress={send} />
    </Page>
  );
}
