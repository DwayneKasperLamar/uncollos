import { type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Icon, type IconName } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Note, Text } from '@/components/ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

function Row({ icon, label, hint, dim, onPress, last }: { icon: IconName; label: string; hint?: string; dim?: boolean; onPress?: () => void; last?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!onPress} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
      <Icon name={icon} size={18} color={dim ? 'muted' : 'ink'} />
      <Text weight={700} size={13} color={dim ? 'muted' : 'ink'} style={{ flex: 1 }}>{label}</Text>
      {hint ? <Text color="muted" size={11}>{hint}</Text> : null}
    </Pressable>
  );
}
const Group = ({ children }: { children: ReactNode }) => {
  const { c } = useTheme();
  return <View style={{ backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' }}>{children}</View>;
};

export default function You() {
  const { c } = useTheme();
  const { profile, signOut } = useStore();
  const name = profile?.name ?? 'Your account';
  return (
    <Screen bottom={false}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Text weight={800} size={24} accessibilityRole="header">You</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text weight={900} size={20} style={{ color: '#0B0B0C' }}>{name.charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <Text weight={800} size={15}>{name}</Text>
            {profile?.email ? <Text color="muted" size={12} weight={500}>{profile.email}</Text> : null}
          </View>
        </View>
        <Group>
          <Row icon="bag" label="Orders" hint="Soon" dim />
          <Row icon="pin" label="Delivery addresses" hint="Soon" dim />
          <Row icon="bell" label="Notifications" hint="Soon" dim />
          <Row icon="moon" label="Appearance" hint="Follows your phone" dim last />
        </Group>
        <Group>
          <Row icon="plus" label="Sell your art" hint="Soon" dim />
          <Row icon="help" label="Help" hint="Soon" dim />
          <Row icon="out" label="Log out" onPress={signOut} last />
        </Group>
        <Note>Rows marked Soon are not built yet, so they do nothing. The app never promises what is not there.</Note>
      </ScrollView>
    </Screen>
  );
}
