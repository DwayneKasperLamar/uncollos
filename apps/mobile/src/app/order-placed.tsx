import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Note, Text } from '@/components/ui';
import { useTheme } from '@/lib/theme';

const STEPS = [
  { t: 'Paid', s: 'Confirmed by the server', done: true },
  { t: 'Printed and framed', s: 'Made to order, about [n] days', done: false },
  { t: 'On its way', s: 'Silkroad collects it', done: false },
  { t: 'Delivered', s: 'To your address', done: false },
];

export default function OrderPlaced() {
  const router = useRouter();
  const { c } = useTheme();
  return (
    <Screen>
      <View style={{ flex: 1, padding: 20, gap: 16, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <View style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={30} color="onPrimary" /></View>
          <Text weight={900} size={26} accessibilityRole="header">Order placed</Text>
          <Text color="muted" size={12} weight={500} align="center">Order [#0000] · we will tell you at each step.</Text>
        </View>
        <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 16, gap: 16 }}>
          {STEPS.map((s) => (
            <View key={s.t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: s.done ? c.primary : c.off, backgroundColor: s.done ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {s.done && <Icon name="check" size={12} color="onPrimary" />}
              </View>
              <View><Text weight={800} size={13}>{s.t}</Text><Text color="muted" size={11} weight={500}>{s.s}</Text></View>
            </View>
          ))}
        </View>
        <Note>Each step sends a notification if you turned them on at the start. If you did not, the same steps will be in Orders (coming soon).</Note>
        <Button label="Done" onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}
