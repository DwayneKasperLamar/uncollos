import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Group, Row } from '@/components/Settings';
import { Note, Text } from '@/components/ui';
import { useStore } from '@/lib/store';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';

export default function You() {
  const { c, appearance } = useTheme();
  const router = useRouter();
  const { profile, signOut } = useStore();
  const name = profile?.name ?? 'Your account';
  return (
    <Screen bottom={false}>
      <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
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
          <Row icon="bell" label="Notifications" onPress={() => router.push('/notification-settings')} />
          <Row icon="moon" label="Appearance" hint={appearance === 'system' ? 'Follows your phone' : appearance === 'dark' ? 'Dark' : 'Light'} onPress={() => router.push('/appearance')} last />
        </Group>
        <Group>
          <Row icon="plus" label="Sell your art" hint="Soon" dim />
          <Row icon="help" label="Help" hint="Soon" dim />
          <Row icon="out" label="Log out" onPress={signOut} action last />
        </Group>
        <Note>Rows marked Soon are not built yet, so they do nothing. The app never promises what is not there.</Note>
      </ScrollView>
    </Screen>
  );
}
