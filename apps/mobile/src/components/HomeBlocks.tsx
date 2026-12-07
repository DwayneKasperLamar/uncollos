// The blocks of Home, as staff arranged them in the Atelier. The server has already chosen what goes in each one.
import { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { EventCard } from './Events';
import { FilmBanner } from './FilmBanner';
import { Shaped } from './Shaped';
import { ArtCard, FurnitureCard, SectionHead } from './Shop';
import { Button, Text, tap } from './ui';
import { artTab } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Album, AppEvent, HomeBlock } from '@/lib/types';

/** Where a tap on Home leads. */
export function useGo() {
  const router = useRouter();
  const go = (href: object | string) => router.push(href as unknown as Href);
  return {
    go,
    // Switches to the Art tab with that album chosen.
    album: (name: string) => router.navigate(artTab(name)),
    allArt: () => router.navigate('/art' as Href),
    search: () => router.navigate('/search'),
    art: (id: string, plain?: boolean) => go({ pathname: '/artwork/[id]', params: { id, ...(plain ? { plain: '1' } : {}) } }),
    furniture: (id: string) => go({ pathname: '/furniture/[id]', params: { id } }),
    event: (id: string) => go({ pathname: '/event/[id]', params: { id } }),
  };
}

export function HomeBlocks({ blocks }: { blocks: HomeBlock[] }) {
  return (
    <View style={{ gap: 22 }}>
      {blocks.map((b) => <Block key={b.id} block={b} />)}
    </View>
  );
}

function Block({ block: b }: { block: HomeBlock }) {
  if (b.kind === 'banner') return <Banner block={b} />;
  if (b.kind === 'film') return b.film ? <FilmBanner film={b.film} edge /> : null;
  if (b.kind === 'products') return <Products block={b} />;
  if (b.kind === 'albums') return <Albums block={b} />;
  if (b.kind === 'events') return <Events title={b.heading} events={b.events} />;
  if (b.kind === 'words') {
    return (
      <View style={{ paddingHorizontal: 22, gap: 6 }}>
        <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.5 }}>{b.heading}</Text>
        {b.line ? <Text weight={500} size={13} color="muted">{b.line}</Text> : null}
      </View>
    );
  }
  return null; // a kind of block this version of the app does not know yet
}

/** Up to three pieces hung side by side, the first in the middle and largest. */
function Wall({ covers, height }: { covers: string[]; height: number }) {
  const { width } = useWindowDimensions();
  const order = covers.length > 2 ? [covers[1], covers[0], covers[2]] : covers;
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, overflow: 'hidden' }}>
      {order.map((uri) => {
        const middle = uri === covers[0];
        const h = Math.round(height * (middle ? 0.84 : 0.6));
        const most = Math.round((width - 32) * (middle ? 0.42 : 0.28));
        return <Shaped key={uri} uri={uri} guess={0.8} size={(r) => ({ width: Math.min(most, Math.round(h * r)), height: Math.min(h, Math.round(most / r)) })} />;
      })}
    </View>
  );
}

function Banner({ block: b }: { block: HomeBlock }) {
  const { c } = useTheme();
  const to = useGo();
  const opens = b.opens;
  const open = !opens || opens.kind === 'none' ? undefined
    : () => (opens.kind === 'album' ? to.album(opens.target) : opens.kind === 'piece' ? to.art(opens.target) : opens.kind === 'furniture' ? to.furniture(opens.target) : to.event(opens.target));
  const ratio = b.imageRatio ? b.imageRatio[0] / b.imageRatio[1] : 4 / 3;
  return (
    <View style={{ marginHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: 'hidden' }}>
      <Pressable accessibilityRole={open ? 'button' : undefined} accessibilityLabel={b.heading} disabled={!open} onPress={() => { tap(); open?.(); }}>
        {b.background === 'wall' ? <Wall covers={b.covers} height={200} /> : null}
        {/* a photo is shown whole, in its own shape */}
        {b.background === 'photo' && b.imageUrl ? <Image source={{ uri: b.imageUrl }} contentFit="contain" transition={220} cachePolicy="memory-disk" style={{ width: '100%', aspectRatio: ratio }} /> : null}
        {b.background === 'film' && b.film ? <FilmBanner film={b.film} edge /> : null}
      </Pressable>
      <View style={{ padding: 16, gap: 4, alignItems: 'flex-start' }}>
        <Text weight={900} size={22} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{b.heading}</Text>
        {b.line ? <Text weight={500} size={12} color="muted">{b.line}</Text> : null}
        {open && b.button ? <Button label={b.button} height={40} onPress={open} style={{ marginTop: 8 }} /> : null}
      </View>
    </View>
  );
}

function Products({ block: b }: { block: HomeBlock }) {
  const to = useGo();
  const { width } = useWindowDimensions();
  const half = (width - 16 * 2 - 10) / 2;
  const plain = b.show === 'plain';
  const seeAll = b.source === 'furniture' ? () => to.go('/furniture') : b.album ? () => to.album(b.album) : to.allArt;
  const cards = (w?: number) =>
    b.source === 'furniture'
      ? b.furniture.map((f) => <FurnitureCard key={f.id} piece={f} width={w} onPress={() => to.furniture(f.id)} />)
      : b.art.map((a) => <ArtCard key={a.id} art={a} plain={plain} width={w} height={210} onPress={() => to.art(a.id, plain)} />);
  return (
    <View style={{ gap: 10 }}>
      <SectionHead title={b.heading} onSeeAll={seeAll} />
      {b.layout === 'row' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{cards()}</ScrollView>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', paddingHorizontal: 16, gap: 10 }}>{cards(b.layout === 'big' ? width - 32 : half)}</View>
      )}
    </View>
  );
}

/** Albums, large, one per swipe. */
function Albums({ block: b }: { block: HomeBlock }) {
  const to = useGo();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [slide, setSlide] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      <SectionHead title={b.heading} onSeeAll={() => to.go('/categories')} />
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {b.albums.map((a: Album) => (
          <View key={a.name} style={{ width, paddingHorizontal: 16 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Album: ${a.name}`} onPress={() => { tap(); to.album(a.name); }}
              style={({ pressed }) => ({ backgroundColor: c.card, borderRadius: 20, padding: 12, gap: 8, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Wall covers={a.covers.slice(0, 3)} height={180} />
              <View>
                <Text weight={900} size={16} lines={1}>{a.name}</Text>
                <Text color="muted" size={11} weight={600}>{`${a.isNew ? 'New · ' : ''}${a.count} ${a.count === 1 ? 'piece' : 'pieces'}`}</Text>
              </View>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      {b.albums.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {b.albums.map((a, i) => <View key={a.name} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: radius.pill, backgroundColor: i === slide ? c.accent : c.line }} />)}
        </View>
      )}
    </View>
  );
}

export function Events({ title, events }: { title: string; events: AppEvent[] }) {
  const to = useGo();
  const { c } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <SectionHead title={title} onSeeAll={events.length > 1 ? () => to.go('/events') : undefined} />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        {events.length === 0 ? (
          <View style={{ borderRadius: radius.card, backgroundColor: c.card, padding: 14, gap: 2 }}>
            <Text weight={800} size={15}>No events yet</Text>
            <Text weight={500} size={12} color="muted">When we host one, it shows here with its tickets.</Text>
          </View>
        ) : (
          events.map((e) => <EventCard key={e.id} event={e} onPress={() => to.event(e.id)} />)
        )}
      </View>
    </View>
  );
}
