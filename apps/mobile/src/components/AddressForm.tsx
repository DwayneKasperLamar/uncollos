// Where an order goes: the fields, used by the Pay screen and You → Delivery addresses.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Chip, Field, Text, tap } from './ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { Address } from '@/lib/types';

export const STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT Abuja', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara'];

export function useAddress(): Address {
  const { address, profile } = useStore();
  return address ?? { name: profile?.name ?? '', phone: '', street: '', city: '', state: '' };
}

export const addressComplete = (a: Address) => !!(a.name.trim() && a.phone.trim() && a.street.trim() && a.city.trim() && a.state);

/** Without `value` it edits the address kept on the phone. Changing where it is drops the map pin, which would now be wrong. */
export function AddressForm({ value, onChange }: { value?: Address; onChange?: (a: Address) => void } = {}) {
  const { c } = useTheme();
  const { setAddress } = useStore();
  const kept = useAddress();
  const a = value ?? kept;
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<Address>) => {
    const moved = 'street' in patch || 'city' in patch || 'state' in patch;
    (onChange ?? setAddress)({ ...a, ...(moved ? { lat: null, lng: null } : {}), ...patch });
  };

  return (
    <>
      <Field placeholder="Full name" value={a.name} onChangeText={(name) => set({ name })} autoComplete="name" textContentType="name" maxLength={80} />
      <Field placeholder="Phone number" value={a.phone} onChangeText={(phone) => set({ phone })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={30} />
      <Field placeholder="Street address" value={a.street} onChangeText={(street) => set({ street })} autoComplete="street-address" textContentType="streetAddressLine1" maxLength={160} />
      <Field placeholder="City or town" value={a.city} onChangeText={(city) => set({ city })} textContentType="addressCity" maxLength={60} />
      <Pressable accessibilityRole="button" accessibilityLabel={a.state ? `State: ${a.state}. Change` : 'Choose your state'} accessibilityState={{ expanded: picking }} onPress={() => { tap(); setPicking((p) => !p); }}
        style={{ height: 52, borderRadius: 16, paddingHorizontal: 16, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text size={14} weight={600} color={a.state ? 'ink' : 'muted'}>{a.state || 'State'}</Text>
        <Text size={11} weight={800}>{picking ? 'Close' : a.state ? 'Change' : 'Choose'}</Text>
      </Pressable>
      {picking && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STATES.map((s) => <Chip key={s} label={s} on={a.state === s} onPress={() => { set({ state: s }); setPicking(false); }} />)}
        </View>
      )}
    </>
  );
}
