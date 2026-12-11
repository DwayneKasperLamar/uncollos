import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { Chips, Loaded, Page, Pill, useLoad } from '@/components/StaffUI';
import { Chip, Field, Text, money } from '@/components/ui';
import { useTheme } from '@/lib/theme';
import { getAlbums, getPieces } from '@/lib/staff';

export default function Pieces() {
  const router = useRouter();
  const { c } = useTheme();
  const { data, error, reload } = useLoad(async () => ({ pieces: await getPieces(), albums: await getAlbums() }));
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('All');
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return (data?.pieces ?? []).filter((p) => p.kind === 'print')
      .filter((p) => (filter === 'All' ? true : filter === 'No price' ? p.priced === false : filter === 'Hidden' ? p.status === 'draft' : p.category === filter))
      .filter((p) => !words || `${p.title} ${p.code ?? ''} ${p.category}`.toLowerCase().includes(words));
  }, [data, q, filter]);
  return (
    <Page title="Pieces">
      <Field placeholder="Search by name or number" value={q} onChangeText={setQ} autoCapitalize="none" returnKeyType="search" />
      <Loaded data={data} error={error} reload={reload}>
        {(d) => (
          <View style={{ gap: 10 }}>
            <Chips>
              {['All', 'No price', 'Hidden', ...d.albums.map((a) => a.name)].map((f) => <Chip key={f} label={f} on={filter === f} onPress={() => setFilter(f)} />)}
            </Chips>
            <Text color="muted" size={11} weight={600}>{`${shown.length} ${shown.length === 1 ? 'piece' : 'pieces'}`}</Text>
            {shown.slice(0, 150).map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.title} onPress={() => router.push({ pathname: '/atelier/piece/[id]', params: { id: p.id } } as unknown as Href)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 16, padding: 10 }}>
                <Image source={p.imageUrl ? { uri: p.imageUrl } : null} contentFit="contain" style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: c.soft }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text weight={800} size={13} lines={1}>{p.title}</Text>
                  <Text color="muted" size={11} weight={600} lines={1}>{`${p.category}${p.code ? ` · ${p.code}` : ''} · ${p.soldOut ? 'Sold out' : `${p.copiesSold} of ${p.editionSize} sold`}`}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text weight={800} size={12}>{p.fromPrice ? `from ${money(p.fromPrice)}` : 'No price'}</Text>
                  <Pill label={p.status === 'live' ? 'In the app' : 'Hidden'} on={p.status === 'live'} />
                </View>
              </Pressable>
            ))}
            {shown.length > 150 ? <Text color="muted" size={11} weight={600}>Showing the first 150. Search to narrow it down.</Text> : null}
          </View>
        )}
      </Loaded>
    </Page>
  );
}
