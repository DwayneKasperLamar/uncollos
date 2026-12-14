import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { AddressForm, addressComplete } from '@/components/AddressForm';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Chip, Field, Note, Text } from '@/components/ui';
import { findMe } from '@/lib/location';
import { addAddress, changeAddress, removeAddress, type AddressDraft, type SavedAddress } from '@/lib/me';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useAddresses } from '@/lib/useAddresses';

/** You → Delivery addresses: the places saved to the account (Home, Office, a friend), one of them the main one. */
export default function DeliveryAddresses() {
  const { c } = useTheme();
  const { profile } = useStore();
  const { list, setList, failed, reload } = useAddresses();
  const [editing, setEditing] = useState<{ id: string | null; draft: AddressDraft } | null>(null);
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState('');

  const open = (a?: SavedAddress) => {
    setSays('');
    setEditing(a ? { id: a.id, draft: { ...a } } : { id: null, draft: { label: list?.length ? '' : 'Home', name: profile?.name ?? '', phone: '', street: '', city: '', state: '', isMain: !list?.length } });
  };
  const run = async (fn: () => Promise<SavedAddress[]>) => {
    setBusy(true);
    setSays('');
    try { setList(await fn()); setEditing(null); } catch (e) { setSays(e instanceof Error ? e.message : 'Could not save. Try again.'); }
    setBusy(false);
  };
  const set = (patch: Partial<AddressDraft>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));
  const pin = async () => {
    setBusy(true);
    setSays('');
    const here = await findMe();
    if (here) set({ lat: here.lat, lng: here.lng });
    else setSays('Your location was not allowed, or this build cannot read it.');
    setBusy(false);
  };

  return (
    <Screen>
      <SubHeader title={editing ? (editing.id ? 'Edit address' : 'New address') : 'Delivery addresses'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12, paddingBottom: 40 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {editing ? (
            <>
              <Field placeholder="Name it: Home, Office…" value={editing.draft.label} onChangeText={(label) => set({ label })} maxLength={30} />
              <AddressForm value={editing.draft} onChange={(a) => set(a)} />
              <Button label={editing.draft.lat != null ? 'Location pinned · pin again' : 'Pin my location'} variant="soft" height={46} disabled={busy} icon={<Icon name="pin" size={16} />} onPress={() => { void pin(); }} />
              <Note>The pin is optional. It is what lets Goyar send a rider. Press it only while standing at this address.</Note>
              {!editing.draft.isMain ? <Chip label="Make this my main address" onPress={() => set({ isMain: true })} /> : <Text color="muted" size={11} weight={700} align="center">This is your main address.</Text>}
              {says ? <Text color="bad" size={12} weight={700}>{says}</Text> : null}
              <Button label={busy ? 'Saving…' : 'Save'} disabled={busy || !addressComplete(editing.draft) || !editing.draft.label.trim()}
                onPress={() => { void run(() => (editing.id ? changeAddress(editing.id, editing.draft) : addAddress(editing.draft))); }} />
              {editing.id ? (
                <Button label="Remove this address" variant="line" height={44} disabled={busy}
                  onPress={() => Alert.alert('Remove this address?', editing.draft.street, [{ text: 'Keep it', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => { void run(() => removeAddress(editing.id!)); } }])} />
              ) : null}
              <Button label="Back to the list" variant="soft" height={42} onPress={() => setEditing(null)} />
            </>
          ) : failed ? (
            <View style={{ alignItems: 'center', gap: 10, paddingTop: 60 }}>
              <Icon name="wifiOff" size={36} color="muted" />
              <Text weight={800} size={15}>Could not load your addresses</Text>
              <Button label="Try again" variant="soft" height={42} onPress={reload} style={{ paddingHorizontal: 28 }} />
            </View>
          ) : !list ? (
            <Text color="muted" size={13}>Loading…</Text>
          ) : (
            <>
              {list.length === 0 ? (
                <View style={{ alignItems: 'center', gap: 6, paddingTop: 50 }}>
                  <Icon name="pin" size={36} color="muted" />
                  <Text weight={800} size={15}>No address saved</Text>
                  <Text color="muted" size={12} weight={500} align="center">Add one now, or type it when you pay.</Text>
                </View>
              ) : null}
              {list.map((a) => (
                <View key={a.id} style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text weight={800} size={14}>{a.isMain ? `${a.label} · Main` : a.label}</Text>
                    <Text color="muted" size={12} weight={500}>{`${a.street}, ${a.city}, ${a.state}`}</Text>
                    {a.lat != null ? <Text color="muted" size={11} weight={600}>Pinned on the map</Text> : null}
                  </View>
                  <Chip label="Edit" onPress={() => open(a)} />
                </View>
              ))}
              <Button label="Add an address" onPress={() => open()} disabled={list.length >= 10} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
