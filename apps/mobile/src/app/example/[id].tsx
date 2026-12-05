import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtImage } from '@/components/ArtImage';
import { Icon } from '@/components/icons';
import { Button, Note, RoundButton, Text } from '@/components/ui';
import { getExample } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Example } from '@/lib/types';

// One mock-up picture, large. It is an example of how framed art can look in a room: no price, no Buy button.
export default function ExamplePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ id: string; example: Example | null; failed: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getExample(id)
      .then((example) => { if (live) setData({ id, example, failed: false }); })
      .catch(() => { if (live) setData({ id, example: null, failed: true }); });
    return () => { live = false; };
  }, [id]);

  const loaded = data && data.id === id ? data : null;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
        <RoundButton label="Back" onPress={goBack}><Icon name="back" size={18} /></RoundButton>
        <Text weight={800} size={17} accessibilityRole="header">In a room</Text>
        <View style={{ width: 38 }} />
      </View>
      {!loaded ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text color="muted" size={13}>Loading…</Text></View>
      ) : !loaded.example ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 }}>
          <Text weight={800} size={16}>{loaded.failed ? 'Could not load this picture' : 'This picture is no longer here'}</Text>
          <Button label="Back to the store" variant="soft" height={42} onPress={goBack} style={{ paddingHorizontal: 28 }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
          <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
            <ArtImage art={loaded.example} />
          </View>
          <Note>Example only. This shows how framed art can look in a room. It is not a product and is not for sale.</Note>
        </ScrollView>
      )}
    </View>
  );
}
