import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Icon } from '@/components/icons';
import { MemeActions, MemeTile } from '@/components/Memes';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Text } from '@/components/ui';
import { getMemeShop, getMyMemes, keepShop, keptShop, settleUnfinished, type Meme } from '@/lib/memes';

/** You > My memes: everything bought, kept on the server, so a new phone can save them again. */
export default function MyMemes() {
  const router = useRouter();
  const [mine, setMine] = useState<Meme[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      await settleUnfinished();
      setMine(await getMyMemes());
      if (!keptShop()) keepShop(await getMemeShop());
    } catch { setFailed(true); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <Screen>
      <SubHeader title="My memes" />
      {failed && !mine ? (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 60 }}>
          <Icon name="wifiOff" size={36} color="muted" />
          <Text weight={800} size={15}>Could not load your memes</Text>
          <Button label="Try again" variant="soft" height={42} onPress={() => void load()} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : !mine ? (
        <Text color="muted" size={13} style={{ padding: 16 }}>Loading…</Text>
      ) : mine.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 60 }}>
          <Icon name="smile" size={36} color="muted" />
          <Text weight={800} size={15}>No memes yet</Text>
          <Button label="See memes" variant="soft" height={42} onPress={() => router.navigate('/memes' as Href)} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : (
        <FlatList
          data={mine}
          keyExtractor={(m) => m.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 10 }}
          contentContainerStyle={{ padding: 12, gap: 14, paddingBottom: 40 }}
          ListHeaderComponent={mine.length > 1 ? (
            <View style={{ paddingBottom: 6 }}>
              <MemeActions kind="meme" itemId="" productId="" price={0} owned ids={mine.map((m) => m.id)} buying={false} onBought={() => {}} />
            </View>
          ) : undefined}
          renderItem={({ item }) => (
            <View style={{ flex: 1 / 2 }}>
              <MemeTile meme={item} onPress={() => router.push({ pathname: '/meme/[id]', params: { id: item.id } } as unknown as Href)} />
            </View>
          )}
        />
      )}
    </Screen>
  );
}
