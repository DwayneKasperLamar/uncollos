import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtImage } from '@/components/ArtImage';
import { FramedArt } from '@/components/FramedArt';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Button, Chip, GlassFill, Note, RoundButton, Text, money, tap } from '@/components/ui';
import { getArtwork, listSimilar, quote } from '@/lib/api';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { frameColours } from '@/lib/tokens';
import type { Artwork, FrameColour, FrameStyle, Quote, Recipe } from '@/lib/types';

const COLOURS: { id: FrameColour; label: string }[] = [{ id: 'oak', label: 'Oak' }, { id: 'walnut', label: 'Walnut' }, { id: 'black', label: 'Plain black' }, { id: 'white', label: 'Chalk white' }];
const STYLES: { id: FrameStyle; label: string }[] = [{ id: 'slim', label: 'Slim' }, { id: 'classic', label: 'Classic' }, { id: 'gallery', label: 'Gallery' }];

export default function ArtworkPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { saved, toggleSaved, addToCart } = useStore();
  const [data, setData] = useState<{ id: string; art: Artwork | null; similar: Artwork[]; failed: boolean } | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [q, setQ] = useState<Quote | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([getArtwork(id), listSimilar(id)])
      .then(([a, s]) => { if (!live) return; setData({ id, art: a, similar: s, failed: false }); if (a) setRecipe({ artworkId: a.id, sizeIndex: Math.max(0, Math.min(1, a.sizes.length - 1)), colour: 'oak', style: 'classic', depth3d: false }); })
      .catch(() => { if (live) setData({ id, art: null, similar: [], failed: true }); });
    return () => { live = false; };
  }, [id]);
  useEffect(() => {
    if (!recipe || !data?.art || data.art.framed || data.art.id !== recipe.artworkId) return;  // a framed picture has no recipe to price
    let live = true;
    quote(recipe).then((x) => { if (live) setQ(x); }).catch(() => {});
    return () => { live = false; };
  }, [recipe, data]);

  const loaded = data && data.id === id ? data : null;
  const art = loaded ? loaded.art : undefined;
  const similar = loaded?.similar ?? [];
  const failed = !!loaded?.failed;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const set = (patch: Partial<Recipe>) => { tap(); setAdded(false); setRecipe((r) => (r ? { ...r, ...patch } : r)); };

  if (art === undefined) {
    return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><Text color="muted" size={13}>Loading…</Text></View>;
  }
  if (art === null || !recipe || recipe.artworkId !== art.id) {
    if (art && (!recipe || recipe.artworkId !== art.id)) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32, paddingTop: insets.top }}>
        <Text weight={800} size={16}>{failed ? 'Could not load this piece' : 'This piece is no longer here'}</Text>
        <Button label="Back to the store" variant="soft" height={42} onPress={goBack} style={{ paddingHorizontal: 28 }} />
      </View>
    );
  }

  const isSaved = saved.includes(art.id);
  if (art.framed) {
    // A picture that already has its own frame: shown exactly as it is. The app never adds a second frame,
    // so there are no frame, style, print or 3D choices. Its price is set in the Atelier and is not set up yet.
    const wide = art.ratio[0] > art.ratio[1];
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 }}>
          <View style={{ backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 64, paddingBottom: 52 }}>
            <Animated.View key={art.id} entering={FadeIn.duration(300)} style={{ width: wide ? 300 : 230, borderRadius: 4, overflow: 'hidden' }}>
              <ArtImage art={art} />
            </Animated.View>
          </View>
          <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 18 }}>
            <View style={{ gap: 3 }}>
              <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{art.title}</Text>
              <Text color="muted" size={12}>by {art.creatorName} · {art.category}</Text>
            </View>
            <View style={{ gap: 4 }}>
              <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>Price</Text>
              <Text weight={800} size={16}>[price to be set]</Text>
              <Text color="muted" size={11} weight={500}>This picture already has its own frame, so it comes as you see it. Nothing is added.</Text>
            </View>
            <View style={{ gap: 6 }}>
              <Text weight={800} size={15}>About this piece</Text>
              <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>[A short description from the creator goes here.]</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {[...art.tags, art.category].map((t) => (
                  <View key={t} style={{ backgroundColor: c.soft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}><Text size={11} weight={600}>{t}</Text></View>
                ))}
              </View>
            </View>
            <View style={{ gap: 12 }}>
              <Text weight={800} size={16}>More like this</Text>
              <Masonry items={similar} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
            </View>
          </View>
        </ScrollView>
        <View style={{ position: 'absolute', top: insets.top + 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
          <RoundButton label="Back" tone="over" size={40} onPress={goBack}><Icon name="back" size={19} color="overInk" /></RoundButton>
          <RoundButton label="Share" tone="over" size={40}><Icon name="share" size={18} color="overInk" /></RoundButton>
        </View>
        <View style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: isSaved }} onPress={() => { tap(); toggleSaved(art.id); }}
            style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}>
            <GlassFill round={26} />
            <View pointerEvents="none"><Icon name="heart" size={21} fill={isSaved} /></View>
          </Pressable>
          <Button label="Add to cart" right="Soon" disabled height={52} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }
  const landscape = art.ratio[0] > art.ratio[1];
  const frameWidth = landscape ? 250 : art.ratio[0] === art.ratio[1] ? 215 : 190;
  const size = art.sizes[recipe.sizeIndex];
  const depthLine = q?.lines.find((l) => l.label === '3D depth');
  const printAndFrame = q ? q.total - (depthLine?.amount ?? 0) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 }}>
        <View style={{ height: 380, backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top }}>
          {/* TODO(3D): this flat framed picture becomes the live three.js frame (drag to turn, Front/Side/Corner). Build plan step 6. */}
          <Animated.View key={`${recipe.colour}-${recipe.style}-${art.id}`} entering={FadeIn.duration(300)}>
            <FramedArt art={art} colour={recipe.colour} style={recipe.style} width={frameWidth} />
          </Animated.View>
          <View style={{ position: 'absolute', bottom: 38, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text size={10} weight={700} color="overInk">Flat preview</Text>
          </View>
        </View>
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 18 }}>
          <View style={{ gap: 3 }}>
            <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{art.title}</Text>
            <Text color="muted" size={12}>by {art.creatorName} · {art.category}</Text>
          </View>

          <View style={{ flexDirection: 'row' }}>
            {[
              [`${size[0]} × ${size[1]}`, 'Print, cm'],
              [q ? `${q.withFrameCm[0]} × ${q.withFrameCm[1]}` : '…', 'With frame, cm'],
              [q?.readyInDays ? `${q.readyInDays} days` : '[n] days', 'Made to order'],
            ].map(([v, l], i) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
                <Text weight={800} size={13}>{v}</Text>
                <Text color="muted" size={10}>{l}</Text>
              </View>
            ))}
          </View>

          <Group title="Size">
            {art.sizes.map((s, i) => <Chip key={i} label={`${s[0]} × ${s[1]} cm`} on={recipe.sizeIndex === i} onPress={() => set({ sizeIndex: i })} />)}
          </Group>
          <Group title="Frame" gap={12}>
            {COLOURS.map((k) => (
              <Pressable key={k.id} accessibilityRole="button" accessibilityLabel={k.label} accessibilityState={{ selected: recipe.colour === k.id }} onPress={() => set({ colour: k.id })} style={{ alignItems: 'center', gap: 5 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: frameColours[k.id], borderWidth: 1, borderColor: c.line }}>
                  {recipe.colour === k.id && <View style={{ position: 'absolute', inset: -5, borderRadius: 25, borderWidth: 2, borderColor: c.ink }} />}
                </View>
                <Text size={10} color="muted" weight={600}>{k.label}</Text>
              </Pressable>
            ))}
          </Group>
          <Group title="Frame style">
            {STYLES.map((s) => <Chip key={s.id} label={s.label} on={recipe.style === s.id} onPress={() => set({ style: s.id })} />)}
          </Group>
          <View>
            <Group title="Print">
              <Chip label="Flat print" on={!recipe.depth3d} onPress={() => set({ depth3d: false })} />
              <Chip label="3D depth" on={recipe.depth3d} onPress={() => set({ depth3d: true })} />
            </Group>
            <Text color="muted" size={11} weight={500} style={{ marginTop: 6 }}>
              {recipe.depth3d ? 'The whole picture becomes layers you can see when you turn the frame. The Gallery style is deeper.' : '3D depth turns the whole picture into layers you can see when you turn the frame. It costs more.'}
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text weight={800} size={15}>About this piece</Text>
            <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>[A short description from the creator goes here.]</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {[...art.tags, art.category].map((t) => (
                <View key={t} style={{ backgroundColor: c.soft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}><Text size={11} weight={600}>{t}</Text></View>
              ))}
            </View>
          </View>

          <View>
            <Text weight={800} size={15} style={{ marginBottom: 2 }}>Details</Text>
            {q && (
              <>
                <Kv k="Print" v={`${size[0]} × ${size[1]} cm, on [paper]`} />
                <Kv k="Frame" v={`${recipe.style[0].toUpperCase()}${recipe.style.slice(1)}, ${COLOURS.find((x) => x.id === recipe.colour)!.label.toLowerCase()}`} />
                <Kv k="Print and frame" v={money(printAndFrame)} />
                {depthLine && <Kv k="3D depth" v={money(depthLine.amount)} />}
                <Kv k="Total" v={money(q.total)} bold />
                <Kv k="Delivery" v="Silkroad, added at checkout" />
              </>
            )}
          </View>
          <Note>Your choices are saved as one recipe. The server prices it and checks it can be made. The app only asks.</Note>

          <View style={{ gap: 12 }}>
            <Text weight={800} size={16}>More like this</Text>
            <Masonry items={similar} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
          </View>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', top: insets.top + 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <RoundButton label="Back" tone="over" size={40} onPress={goBack}><Icon name="back" size={19} color="overInk" /></RoundButton>
        <RoundButton label="Share" tone="over" size={40}><Icon name="share" size={18} color="overInk" /></RoundButton>
      </View>

      <View style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: isSaved }} onPress={() => { tap(); toggleSaved(art.id); }}
          style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}>
          <GlassFill round={26} />
          <View pointerEvents="none"><Icon name="heart" size={21} fill={isSaved} /></View>
        </Pressable>
        <Button
          label={added ? 'Added to cart' : 'Add to cart'}
          right={added ? undefined : q ? money(q.total) : '…'}
          disabled={!q}
          height={52}
          style={{ flex: 1, ...(added ? { backgroundColor: c.good } : {}) }}
          onPress={() => { addToCart(recipe); setAdded(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }}
        />
      </View>
    </View>
  );
}

function Group({ title, children, gap = 6 }: { title: string; children: React.ReactNode; gap?: number }) {
  return (
    <View style={{ gap: 8 }}>
      <Text weight={800} size={10} color="muted" style={{ letterSpacing: 1, textTransform: 'uppercase' }}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{children}</View>
    </View>
  );
}
function Kv({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }}>
      <Text color={bold ? 'ink' : 'muted'} size={12} weight={bold ? 900 : 600}>{k}</Text>
      <Text size={12} weight={bold ? 900 : 700} align="right" style={{ flexShrink: 1 }}>{v}</Text>
    </View>
  );
}
