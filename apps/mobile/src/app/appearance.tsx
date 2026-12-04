import { ScrollView, View } from 'react-native';
import { Group, Row, SubHeader } from '@/components/Settings';
import { Screen } from '@/components/Screen';
import { Note } from '@/components/ui';
import { type Appearance, useTheme } from '@/lib/theme';

const CHOICES: { id: Appearance; label: string; hint: string }[] = [
  { id: 'system', label: 'Follow my phone', hint: 'Light by day, dark at night, as your phone does' },
  { id: 'light', label: 'Light', hint: '' },
  { id: 'dark', label: 'Dark', hint: '' },
];

export default function AppearanceScreen() {
  const { appearance, setAppearance } = useTheme();
  return (
    <Screen>
      <SubHeader title="Appearance" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <Group>
          {CHOICES.map((o, i) => (
            <Row key={o.id} label={o.label} selected={appearance === o.id} onPress={() => setAppearance(o.id)} last={i === CHOICES.length - 1} />
          ))}
        </Group>
        <View><Note>Your choice is kept on this phone. The yellow stays the same in both.</Note></View>
      </ScrollView>
    </Screen>
  );
}
