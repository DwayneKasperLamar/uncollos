import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Group, Row } from '@/components/Settings';
import { Note, Text } from '@/components/ui';
import { listOrders } from '@/lib/api';
import { getMe, type Me } from '@/lib/staff';
import { getMyCreator, type Creator } from '@/lib/creators';
import { getMyStore, type StoreInfo } from '@/lib/stores';
import { useStore } from '@/lib/store';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';

export default function You() {
  const { c, appearance } = useTheme();
  const router = useRouter();
  const { profile, address, signOut } = useStore();
  const name = profile?.name ?? 'Your account';
  const [orders, setOrders] = useState<number | null>(null);
  const [staff, setStaff] = useState<Me | null>(null);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [creator, setCreator] = useState<Creator | null>(null);
  useFocusEffect(useCallback(() => {
    listOrders().then((list) => setOrders(list.length)).catch(() => {});
    // Only staff get an answer; everyone else is told "not found", so the row never shows for them.
    getMe().then(setStaff);
    getMyStore().then((m) => setStore(m.store)).catch(() => {});
    getMyCreator().then((m) => setCreator(m.creator)).catch(() => {});
  }, []));
  return (
    <Screen bottom={false}>
      <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ padding: 16, paddingBottom: 130, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Text weight={800} size={24} accessibilityRole="header">You</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text weight={900} size={20} color="artInk">{name.charAt(0).toUpperCase()}</Text>
          </View>
          <View>
            <Text weight={800} size={15}>{name}</Text>
            {profile?.email ? <Text color="muted" size={12} weight={500}>{profile.email}</Text> : null}
          </View>
        </View>
        <Group>
          <Row icon="bag" label="Orders" hint={orders ? String(orders) : undefined} onPress={() => router.push('/orders' as Href)} />
          <Row icon="ticket" label="My tickets" onPress={() => router.push('/my-tickets' as Href)} />
          <Row icon="smile" label="My memes" onPress={() => router.push('/my-memes' as Href)} />
          <Row icon="chat" label="Messages" onPress={() => router.push('/chats' as Href)} />
          <Row icon="pin" label="Delivery addresses" hint={address?.city || undefined} onPress={() => router.push('/address' as Href)} />
          <Row icon="bell" label="Notifications" onPress={() => router.push('/notification-settings')} />
          <Row icon="moon" label="Appearance" hint={appearance === 'system' ? 'Follows your phone' : appearance === 'dark' ? 'Dark' : 'Light'} onPress={() => router.push('/appearance')} last />
        </Group>
        <Group>
          <Row icon="box" label={store ? 'My store' : 'Become a partner store'} hint={store ? (store.status === 'partner' ? 'Partner' : store.status === 'waiting' ? 'Waiting' : 'Not approved') : undefined} onPress={() => router.push((store ? '/store' : '/store/apply') as Href)} last />
        </Group>
        {staff ? (
          <Group>
            <Row icon="art" label="Atelier" hint={staff.role === 'super_admin' ? 'Super admin' : 'Admin'} onPress={() => router.push('/atelier' as Href)} last />
          </Group>
        ) : null}
        <Group>
          <Row icon="plus" label={creator ? 'Creator studio' : 'Sell your art'} hint={creator ? (creator.status === 'accepted' ? 'Artist' : creator.status === 'waiting' ? 'Waiting' : 'Not accepted') : undefined} onPress={() => router.push('/creator' as Href)} />
          <Row icon="ticket" label="Royalties" hint="Claims" onPress={() => router.push('/claims' as Href)} />
          <Row icon="help" label="Help" hint="Soon" dim />
          <Row icon="out" label="Log out" onPress={signOut} action />
          <Row icon="close" label="Delete my account" onPress={() => router.push('/delete-account' as Href)} last />
        </Group>
        <Note>Rows marked Soon are not built yet, so they do nothing. The app never promises what is not there.</Note>
      </ScrollView>
    </Screen>
  );
}
