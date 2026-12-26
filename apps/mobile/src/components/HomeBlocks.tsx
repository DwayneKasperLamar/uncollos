// The blocks of Home, as staff arranged them in the Atelier. The server has already chosen what goes in each one.
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { EventCard } from './Events';
import { FilmBanner } from './FilmBanner';
import { Slides } from './RoomHero';
import { Shaped } from './Shaped';
import { Icon } from './icons';
import { ArtCard, SectionHead } from './Shop';
import { Button, Text, tap } from './ui';
import { artTab } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { AppEvent, HomeBlock } from '@/lib/types';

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

const isSlide = (b: HomeBlock) => b.kind === 'banner' && b.background === 'photo' && !!b.imageUrl;

export function HomeBlocks({ blocks }: { blocks: HomeBlock[] }) {
  // Photo banners that sit next to each other become one slider that swipes.
  const parts: (HomeBlock | HomeBlock[])[] = [];
  for (const b of blocks) {
    const last = parts[parts.length - 1];
    if (isSlide(b) && Array.isArray(last)) last.push(b);
    else parts.push(isSlide(b) ? [b] : b);
  }
  return (
    <View style={{ gap: 22 }}>
      {parts.map((p) => Array.isArray(p) ? <PhotoSlider key={p[0].id} slides={p} /> : <Block key={p.id} block={p} />)}
    </View>
  );
}

function PhotoSlider({ slides }: { slides: HomeBlock[] }) {
  const to = useGo();
  return (
    <Slides slides={slides.map((b) => {
      const o = b.opens;
      const open = !o || o.kind === 'none' ? undefined : () => (o.kind === 'album' ? to.album(o.target) : o.kind === 'piece' ? to.art(o.target) : o.kind === 'furniture' ? to.furniture(o.target) : to.event(o.target));
      return { key: b.id, source: { uri: b.imageUrl as string }, label: b.heading || undefined, sub: b.line || undefined, onPress: open, animation: b.animation };
    })} />
  );
}

function Block({ block: b }: { block: HomeBlock }) {
  if (b.kind === 'banner') return <Banner block={b} />;
  if (b.kind === 'film') return b.film ? <FilmBanner film={b.film} edge /> : null;
  // Home is art, events and tickets: albums (categories) and furniture are not shown here, even if a block for them exists.
  if (b.kind === 'products') return b.source === 'furniture' ? null : <Products block={b} />;
  if (b.kind === 'albums') return null;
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
  // With no picture a banner is an offer card: flat yellow, the words, and a round arrow when it leads somewhere.
  if (!b.background) {
    return (
      <Pressable accessibilityRole={open ? 'button' : undefined} accessibilityLabel={`${b.heading}${b.button ? `, ${b.button}` : ''}`} disabled={!open} onPress={() => { tap(); open?.(); }}
        style={({ pressed }) => ({ marginHorizontal: 16, borderRadius: 24, backgroundColor: c.accent, paddingHorizontal: 18, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 12, transform: [{ scale: pressed && open ? 0.98 : 1 }] })}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text weight={900} size={19} color="artInk" accessibilityRole="header" style={{ letterSpacing: -0.3 }}>{b.heading}</Text>
          {b.line ? <Text weight={600} size={12} color="artInk" style={{ opacity: 0.8 }}>{b.line}</Text> : null}
        </View>
        {open ? <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.artInk, alignItems: 'center', justifyContent: 'center' }}><Icon name="next" size={18} color="accent" /></View> : null}
      </Pressable>
    );
  }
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
  const seeAll = b.album ? () => to.album(b.album) : to.allArt;
  const cards = (w?: number) =>
    b.art.map((a) => <ArtCard key={a.id} art={a} plain={plain} width={w} height={210} onPress={() => to.art(a.id, plain)} />);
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

export function Events({ title, events }: { title: string; events: AppEvent[] }) {
  const to = useGo();
  const { c } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <SectionHead title={title} onSeeAll={events.length > 1 ? () => to.go('/events') : undefined} />
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        {events.length === 0 ? (
          <View style={{ borderRadius: radius.card, backgroundColor: c.accent, padding: 16, gap: 2 }}>
            <Text weight={900} size={16} color="artInk">No events right now</Text>
            <Text weight={600} size={12} color="artInk" style={{ opacity: 0.75 }}>When we host one, it shows here with its tickets.</Text>
          </View>
        ) : (
          events.map((e) => <EventCard key={e.id} event={e} onPress={() => to.event(e.id)} />)
        )}
      </View>
    </View>
  );
}
