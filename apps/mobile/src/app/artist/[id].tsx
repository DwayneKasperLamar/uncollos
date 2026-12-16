import { Image, Linking, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Loaded, Page, Pill, useLoad } from '@/components/StaffUI';
import { Button, Note, Text, tap } from '@/components/ui';
import { getArtist } from '@/lib/creators';
import { useTheme } from '@/lib/theme';

/** What anyone may see of an artist: their name, a few words, a link and their pieces. A piece that is only shown has no price and no cart button. */
export default function Artist() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const { data, error, reload } = useLoad(() => getArtist(String(id)));
  const link = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
  return (
    <Page title="Artist">
      <Loaded data={data} error={error} reload={reload}>
        {(a) => (
          <View style={{ gap: 14 }}>
            <View style={{ alignItems: 'center', gap: 8, paddingHorizontal: 12 }}>
              <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.soft, borderWidth: 2, borderColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text weight={900} size={26}>{a.artistName.charAt(0).toUpperCase()}</Text>
              </View>
              <Text weight={900} size={22} align="center" accessibilityRole="header">{a.artistName}</Text>
              <Pill label="Verified artist" on />
              {a.bio ? <Text color="muted" size={13} weight={500} align="center">{a.bio}</Text> : null}
              {a.link ? <Button label="Their work online" variant="soft" height={40} onPress={() => { Linking.openURL(link(a.link)).catch(() => {}); }} /> : null}
            </View>
            {a.pieces.length === 0 ? <Note>No pieces shown yet.</Note> : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {a.pieces.map((p) => (
                  <Pressable key={p.id} accessibilityRole={p.forSale ? 'button' : 'image'} accessibilityLabel={`${p.title}${p.forSale ? '' : '. Shown only'}`} disabled={!p.forSale}
                    onPress={() => { tap(); router.push(`/artwork/${p.id}` as Href); }} style={{ width: '48%', gap: 6 }}>
                    <View style={{ height: 190, borderRadius: 16, backgroundColor: c.soft, overflow: 'hidden' }}>
                      {p.thumbUrl || p.imageUrl ? <Image source={{ uri: (p.thumbUrl ?? p.imageUrl)! }} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text weight={700} size={12} lines={1} style={{ flex: 1 }}>{p.title}</Text>
                      {!p.forSale ? <Pill label="Shown only" /> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
            <Pill label="Posts and videos · Soon" />
          </View>
        )}
      </Loaded>
    </Page>
  );
}
