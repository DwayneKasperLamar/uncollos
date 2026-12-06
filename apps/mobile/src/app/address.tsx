import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { AddressForm } from '@/components/AddressForm';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Note } from '@/components/ui';

export default function DeliveryAddress() {
  return (
    <Screen>
      <SubHeader title="Delivery address" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <AddressForm />
          <Note>Saved on this phone as you type, and filled in for you when you pay. Keeping more than one address is Soon.</Note>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
