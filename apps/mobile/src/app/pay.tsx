import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Note, RoundButton, Text, money, tap } from '@/components/ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useCartDetails } from '@/lib/useCartDetails';

type Method = 'card' | 'crypto';

export default function Pay() {
  const router = useRouter();
  const { c } = useTheme();
  const { profile, clearCart } = useStore();
  const { items, loading } = useCartDetails();
  const [method, setMethod] = useState<Method>('card');
  const [paying, setPaying] = useState(false);

  function pay() {
    setPaying(true);
    // MOCK: the server starts the payment with Paystack, Flutterwave or the crypto provider, then confirms it.
    // The app never decides a payment worked; it waits for the server's answer.
    setTimeout(() => { clearCart(); router.replace('/order-placed'); }, 900);
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={() => router.back()}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">Pay</Text>
        <View style={{ width: 38 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Label t="Deliver to" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.card, borderRadius: 18, padding: 14 }}>
          <Icon name="pin" size={18} />
          <View style={{ flex: 1 }}>
            <Text weight={800} size={13}>{profile?.name ?? '[Your name]'}</Text>
            <Text color="muted" size={11} weight={500}>[Your delivery address]</Text>
          </View>
          <Text weight={700} size={11} style={{ textDecorationLine: 'underline' }}>Change</Text>
        </View>
        <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text color="muted" size={12} weight={600}>Delivery by Silkroad</Text><Text size={12} weight={700}>[from Silkroad]</Text>
          </View>
          <Text color="muted" size={11} weight={500}>Framed pieces are delivered by Silkroad. They are fragile, so they are wrapped and marked.</Text>
        </View>
        <Label t="Pay with" />
        <Radio id="card" title="Card or bank transfer" sub="[Paystack or Flutterwave]" method={method} onPick={setMethod} />
        <Radio id="crypto" title="Crypto" sub="[Your own setup]" method={method} onPick={setMethod} />
        <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14 }}>
          <Row k="Items" v={money(items)} />
          <Row k="Delivery" v="[calculated]" />
          <Row k="Total" v={money(items)} bold />
        </View>
        <Button label={paying ? 'Paying…' : 'Pay'} right={paying ? undefined : money(items)} disabled={paying || loading || items === 0} onPress={pay} height={52} />
        <Note>The server works out these amounts again and confirms the payment. If anything differs, it wins and the app shows the real figure.</Note>
      </ScrollView>
    </Screen>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: k === 'Items' ? 0 : 1, borderTopColor: c.line }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700}>{v}</Text>
    </View>
  );
}

function Label({ t }: { t: string }) {
  return <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase', marginBottom: -4 }}>{t}</Text>;
}

function Radio({ id, title, sub, method, onPick }: { id: Method; title: string; sub: string; method: Method; onPick: (m: Method) => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected: method === id }} onPress={() => { tap(); onPick(id); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 16, padding: 13, borderWidth: 1.5, borderColor: method === id ? c.ink : 'transparent' }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.ink, alignItems: 'center', justifyContent: 'center' }}>
        {method === id && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.ink }} />}
      </View>
      <View style={{ flex: 1 }}><Text weight={800} size={13}>{title}</Text><Text color="muted" size={11} weight={500}>{sub}</Text></View>
    </Pressable>
  );
}
