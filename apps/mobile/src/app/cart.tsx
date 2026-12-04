import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FramedArt } from '@/components/FramedArt';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Note, RoundButton, Text, money, tap } from '@/components/ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useCartDetails } from '@/lib/useCartDetails';

export default function Cart() {
  const router = useRouter();
  const { c } = useTheme();
  const { cart, changeQty } = useStore();
  const { rows, loading, failed, items } = useCartDetails();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={goBack}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">Cart</Text>
        <View style={{ width: 38 }} />
      </View>
      {cart.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 40 }}>
          <Icon name="bag" size={40} color="muted" />
          <Text weight={800} size={16}>Your cart is empty</Text>
          <Text color="muted" size={12} weight={500} align="center">Art you add on its page waits here.</Text>
          <Button label="Browse art" variant="soft" height={42} onPress={() => router.replace('/')} style={{ paddingHorizontal: 28, marginTop: 8 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} showsVerticalScrollIndicator={false}>
          {failed && <Text color="bad" size={12} weight={700}>Could not load prices. Check your connection and open the cart again.</Text>}
          {loading && rows.length === 0 && <Text color="muted" size={12}>Loading…</Text>}
          {rows.map((r) => {
            const l = cart[r.index]?.recipe;
            if (!l) return null;
            return (
              <View key={r.index} style={{ flexDirection: 'row', gap: 14, backgroundColor: c.card, borderRadius: 18, padding: 12 }}>
                <View style={{ width: 84, alignItems: 'center', justifyContent: 'center' }}>
                  <FramedArt art={r.art} colour={l.colour} style={l.style} width={70} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text weight={800} size={13}>{r.art.title}</Text>
                  <Text color="muted" size={11} weight={500} style={{ lineHeight: 16 }}>
                    {r.quote.printCm[0]} × {r.quote.printCm[1]} cm print{'\n'}{l.style[0].toUpperCase() + l.style.slice(1)} frame, {l.colour}{'\n'}{l.depth3d ? '3D depth' : 'Flat print'}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <Text weight={800} size={13}>{money(r.quote.total)}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Step label="Fewer" glyph="−" onPress={() => changeQty(r.index, -1)} />
                      <Text weight={800} size={13}>{r.qty}</Text>
                      <Step label="More" glyph="+" onPress={() => changeQty(r.index, 1)} />
                    </View>
                  </View>
                </View>
              </View>
            );
          })}
          <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 14 }}>
            <Line k="Items" v={money(items)} />
            <Line k="Delivery by Silkroad" v="added next" />
            <Line k="Subtotal" v={money(items)} bold />
          </View>
          <Button label="Go to pay" disabled={loading || rows.length === 0} onPress={() => router.push('/pay')} />
          <Note>Made to order, ready in [n] days. The server works out these same amounts again when you pay.</Note>
        </ScrollView>
      )}
    </Screen>
  );
}

function Step({ label, glyph, onPress }: { label: string; glyph: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} hitSlop={6} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Text weight={800} size={16}>{glyph}</Text>
    </Pressable>
  );
}
function Line({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: k === 'Items' ? 0 : 1, borderTopColor: c.line }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700}>{v}</Text>
    </View>
  );
}
