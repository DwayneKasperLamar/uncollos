import { Image, Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Card, Loaded, Page, Pill, useLoad } from '@/components/StaffUI';
import { Button, Note, Text } from '@/components/ui';
import { getMyCreator, stageWords } from '@/lib/creators';
import { useTheme } from '@/lib/theme';

/** The creator's own page: where their application stands and, once accepted, their pieces. Drawing 2026-12-16, section 3b. */
export default function Studio() {
  const router = useRouter();
  const { c } = useTheme();
  const { data, error, reload } = useLoad(getMyCreator);
  return (
    <Page title="Creator studio">
      <Loaded data={data} error={error} reload={reload}>
        {(m) => !m.creator ? (
          <View style={{ gap: 12 }}>
            <Note>Sell your own art with Uncollos, or show it with your name on it. You send proof that a piece is yours, we look at it by hand, and you set your own prices. What you earn is agreed with you in writing. Paying out is Soon.</Note>
            <Button label="Become a creator" onPress={() => router.push('/creator/apply' as Href)} />
          </View>
        ) : m.creator.status === 'waiting' ? (
          <Card>
            <Text weight={900} size={16}>Waiting for a decision</Text>
            <Text color="muted" size={13} weight={500}>{`We have your application as ${m.creator.artistName}. A person at Uncollos looks at every one by hand. We will tell you here and in your notifications.`}</Text>
            {m.creator.decisionNote ? <Text size={13} weight={600}>{m.creator.decisionNote}</Text> : null}
          </Card>
        ) : m.creator.status === 'declined' ? (
          <View style={{ gap: 12 }}>
            <Card>
              <Text weight={900} size={16}>Not accepted</Text>
              {m.creator.decisionNote ? <Text size={13} weight={600}>{m.creator.decisionNote}</Text> : null}
              <Text color="muted" size={12} weight={500}>You can fix what was missing and apply again.</Text>
            </Card>
            <Button label="Apply again" variant="soft" onPress={() => router.push('/creator/apply' as Href)} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text weight={900} size={17} lines={1}>{m.creator.artistName}</Text>
                  <Text color="muted" size={12} weight={500}>{`${m.pieces.length} ${m.pieces.length === 1 ? 'piece' : 'pieces'} · ${m.pieces.reduce((n, p) => n + p.copiesSold, 0)} sold`}</Text>
                </View>
                <Pill label="Verified artist" on />
              </View>
            </Card>
            <Button label="Add a piece" onPress={() => router.push('/creator/add' as Href)} />
            <Button label="See my public page" variant="soft" height={44} onPress={() => router.push(`/artist/${m.creator!.id}` as Href)} />
            <Button label="Post a video · Soon" variant="soft" height={44} disabled />
            <Text weight={800} size={13} style={{ marginTop: 4 }}>Your pieces</Text>
            {m.pieces.length === 0 ? <Note>No pieces yet. Add your first one.</Note> : m.pieces.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.title}. ${stageWords[p.stage]}`} onPress={() => router.push(`/creator/piece/${p.id}` as Href)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.card, borderRadius: 16, padding: 10 }}>
                {p.imageUrl ? <Image source={{ uri: p.imageUrl }} resizeMode="cover" style={{ width: 46, height: 58, borderRadius: 8, backgroundColor: c.soft }} accessibilityLabel={p.title} /> : <View style={{ width: 46, height: 58, borderRadius: 8, backgroundColor: c.soft }} />}
                <View style={{ flex: 1 }}>
                  <Text weight={800} size={14} lines={1}>{p.title}</Text>
                  <Text color="muted" size={11} weight={600}>{p.wants === 'show' ? 'Shown, not sold' : p.stage === 'listed' ? `${p.copiesSold} sold` : p.priced ? 'Priced' : 'No price yet'}</Text>
                </View>
                <Pill label={stageWords[p.stage]} on={p.stage === 'listed' || p.stage === 'showcase'} />
              </Pressable>
            ))}
            <Note>What you earn from a sale is agreed with you in writing, not set by the app. Paying out is Soon.</Note>
          </View>
        )}
      </Loaded>
    </Page>
  );
}
