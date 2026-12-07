import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { FilmBanner } from '@/components/FilmBanner';
import { Events, HomeBlocks, useGo } from '@/components/HomeBlocks';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { AlbumCard, ArtCard, BagButton, FurnitureCard, SectionHead, Whole } from '@/components/Shop';
import { Button, GlassFill, Text, tap } from '@/components/ui';
import { getFeed, listArtworks } from '@/lib/api';
import { navScroll } from '@/lib/nav';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Album, Artwork, Feed } from '@/lib/types';

/** Home. Staff arrange it from blocks in the Atelier; with none switched on it builds itself from what is new.
 *  After that comes all the art in two columns, which keeps loading, unless staff switched that off. */
export default function Home() {
  const { c } = useTheme();
  const to = useGo();
  const { saved, toggleSaved } = useStore();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState<{ items: Artwork[]; next: number | null; loading: boolean }>({ items: [], next: null, loading: false });
  const asking = useRef(false);

  const load = useCallback(() =>
    Promise.all([getFeed(), listArtworks().catch(() => null)])
      .then(([f, page]) => { setFeed(f); setOffline(false); setMore({ items: page?.items ?? [], next: page?.next ?? null, loading: false }); })
      .catch(() => setOffline(true))
      .finally(() => setRefreshing(false)), []);
  useEffect(() => { void load(); }, [load]);

  const endless = !!feed && feed.endless !== false;
  const loadMore = () => {
    if (!endless || more.next === null || asking.current) return;
    asking.current = true;
    setMore((m) => ({ ...m, loading: true }));
    listArtworks(undefined, more.next)
      .then((page) => setMore((m) => ({ items: [...m.items, ...page.items.filter((a) => !m.items.some((b) => b.id === a.id))], next: page.next, loading: false })))
      .catch(() => setMore((m) => ({ ...m, loading: false })))
      .finally(() => { asking.current = false; });
  };
  const refresh = () => { setRefreshing(true); void load(); };

  const search = (
    <Pressable accessibilityRole="button" accessibilityLabel="Search art, albums, furniture" onPress={() => { tap(); to.search(); }}
      style={{ marginHorizontal: 16, height: 48, borderRadius: radius.field, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
      <Icon name="search" size={18} color="muted" />
      <Text size={14} color="muted">Search art, albums, furniture</Text>
    </Pressable>
  );

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('../../../assets/images/logo.png')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent }} accessibilityLabel="Uncollos logo" />
          <Text weight={800} size={20}>Uncollos</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => { tap(); to.go('/notification-settings'); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
            <GlassFill round={20} />
            <View pointerEvents="none"><Icon name="bell" size={19} /></View>
          </Pressable>
          <BagButton />
        </View>
      </View>

      {!feed ? (
        <ScrollView onScroll={navScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.muted} colors={[c.muted]} />}>
          {search}
          {offline ? (
            <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
              <Icon name="wifiOff" size={40} color="muted" />
              <Text weight={800} size={16}>You are offline</Text>
              <Button label="Try again" variant="soft" height={42} onPress={() => { setOffline(false); void load(); }} style={{ paddingHorizontal: 28 }} />
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, gap: 12 }} accessibilityLabel="Loading">{[230, 190, 150].map((h) => <View key={h} style={{ height: h, borderRadius: radius.card, backgroundColor: c.soft }} />)}</View>
          )}
        </ScrollView>
      ) : (
        <Masonry
          items={endless ? more.items : []}
          saved={saved}
          onOpen={(a) => to.art(a.id)}
          onToggleSave={(a) => toggleSaved(a.id)}
          onEndReached={loadMore}
          loadingMore={more.loading}
          refreshing={refreshing}
          onRefresh={refresh}
          bottomPad={130}
          edgeHeader
          header={
            <View style={{ gap: 18 }}>
              {search}
              {feed.blocks?.length ? <HomeBlocks blocks={feed.blocks} /> : <Automatic feed={feed} />}
              {endless && more.items.length > 0 ? <SectionHead title="Keep looking" onSeeAll={to.allArt} /> : null}
            </View>
          }
        />
      )}
    </Screen>
  );
}

/** Home when staff have not arranged it: new albums, events, new art, furniture and a film. */
function Automatic({ feed }: { feed: Feed }) {
  const to = useGo();
  const { width } = useWindowDimensions();
  return (
    <View style={{ gap: 14 }}>
      {feed.albums.length > 0 && <Featured albums={feed.albums.slice(0, 3)} width={width} onOpen={to.album} />}
      {feed.albums.length > 0 && (
        <>
          <SectionHead title="New albums" onSeeAll={() => to.go('/categories')} />
          <Shelf>{feed.albums.slice(0, 8).map((a) => <AlbumCard key={a.name} album={a} onPress={() => to.album(a.name)} />)}</Shelf>
        </>
      )}
      <Events title="Events and tickets" events={feed.events.slice(0, 1)} />
      {feed.art.length > 0 && (
        <>
          <SectionHead title="New art" onSeeAll={to.allArt} />
          <Shelf>{feed.art.map((a) => <ArtCard key={a.id} art={a} onPress={() => to.art(a.id)} />)}</Shelf>
        </>
      )}
      {feed.furniture.length > 0 && (
        <>
          <SectionHead title="Furniture" onSeeAll={() => to.go('/furniture')} />
          <Shelf>{feed.furniture.map((f) => <FurnitureCard key={f.id} piece={f} onPress={() => to.furniture(f.id)} />)}</Shelf>
        </>
      )}
      {feed.film ? (
        <>
          <SectionHead title="Film" />
          <FilmBanner film={feed.film} />
        </>
      ) : null}
    </View>
  );
}

/** A sideways row. */
function Shelf({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{children}</ScrollView>;
}

/** The newest albums, large, one per swipe, with its pictures. */
function Featured({ albums, width, onOpen }: { albums: Album[]; width: number; onOpen: (name: string) => void }) {
  const { c } = useTheme();
  const [slide, setSlide] = useState(0);
  const card = width - 32;
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / width))}>
        {albums.map((a) => (
          <View key={a.name} style={{ width, paddingHorizontal: 16 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${a.isNew ? 'New album: ' : 'Album: '}${a.name}`} onPress={() => { tap(); onOpen(a.name); }}
              style={({ pressed }) => ({ width: card, backgroundColor: c.card, borderRadius: 20, padding: 10, gap: 8, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
              <Whole uri={a.covers[0]} height={230} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text weight={900} size={17} lines={1}>{a.isNew ? `New album: ${a.name}` : a.name}</Text>
                  <Text color="muted" size={11} weight={600}>{`${a.count} ${a.count === 1 ? 'piece' : 'pieces'}`}</Text>
                </View>
                {a.covers.slice(1).map((uri) => <View key={uri} style={{ width: 40 }}><Whole uri={uri} height={46} /></View>)}
              </View>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      {albums.length > 1 && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          {albums.map((a, i) => <View key={a.name} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === slide ? c.accent : c.line }} />)}
        </View>
      )}
    </View>
  );
}
