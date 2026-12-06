import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Image, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { EventCard } from '@/components/Events';
import { FilmBanner } from '@/components/FilmBanner';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { AlbumCard, ArtCard, BagButton, FurnitureCard, SectionHead, Whole } from '@/components/Shop';
import { Button, Chip, GlassFill, Text, tap } from '@/components/ui';
import { getFeed } from '@/lib/api';
import { artTab, navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Album, Feed } from '@/lib/types';

const FILTERS = ['All', 'Albums', 'Events', 'Art', 'Furniture'] as const;
type Filter = (typeof FILTERS)[number];

/** Home is a feed of what is going on: new albums, events, new art, furniture, a film. The server decides what is in it. */
export default function Home() {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('All');

  const load = useCallback(() =>
    getFeed()
      .then((f) => { setFeed(f); setOffline(false); })
      .catch(() => setOffline(true))
      .finally(() => setRefreshing(false)), []);
  useEffect(() => { void load(); }, [load]);

  // Android's back button: from a filter it goes back to All; only on All does it leave the app.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (filter === 'All') return false;
        setFilter('All');
        return true;
      });
      return () => sub.remove();
    }, [filter]),
  );

  const go = (href: object | string) => router.push(href as unknown as Href);
  // Switches to the Art tab with that album chosen.
  const openAlbum = (name: string) => router.navigate(artTab(name));
  const openArt = (id: string) => go({ pathname: '/artwork/[id]', params: { id } });
  const openPiece = (id: string) => go({ pathname: '/furniture/[id]', params: { id } });
  const openEvent = (id: string) => go({ pathname: '/event/[id]', params: { id } });
  const shows = (f: Filter) => filter === 'All' || filter === f;
  const half = (width - 16 * 2 - 10) / 2;

  return (
    <Screen bottom={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <Image source={require('../../../assets/images/logo.png')} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.accent }} accessibilityLabel="Uncollos logo" />
          <Text weight={800} size={20}>Uncollos</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={() => { tap(); go('/notification-settings'); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
            <GlassFill round={20} />
            <View pointerEvents="none"><Icon name="bell" size={19} /></View>
          </Pressable>
          <BagButton />
        </View>
      </View>

      <ScrollView onScroll={navScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={c.muted} colors={[c.muted]} />}>
        <Pressable accessibilityRole="button" accessibilityLabel="Search art, albums, furniture" onPress={() => { tap(); router.navigate('/search'); }}
          style={{ marginHorizontal: 16, height: 48, borderRadius: radius.field, backgroundColor: c.soft, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
          <Icon name="search" size={18} color="muted" />
          <Text size={14} color="muted">Search art, albums, furniture</Text>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
          {FILTERS.map((f) => <Chip key={f} label={f} on={filter === f} onPress={() => setFilter(f)} />)}
        </ScrollView>

        {!feed ? (
          offline ? (
            <View style={{ alignItems: 'center', padding: 32, gap: 10 }}>
              <Icon name="wifiOff" size={40} color="muted" />
              <Text weight={800} size={16}>You are offline</Text>
              <Button label="Try again" variant="soft" height={42} onPress={() => { setOffline(false); void load(); }} style={{ paddingHorizontal: 28 }} />
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, gap: 12 }} accessibilityLabel="Loading">{[230, 190, 150].map((h) => <View key={h} style={{ height: h, borderRadius: radius.card, backgroundColor: c.soft }} />)}</View>
          )
        ) : (
          <>
            {filter === 'All' && feed.albums.length > 0 && <Featured albums={feed.albums.slice(0, 3)} width={width} onOpen={openAlbum} />}

            {shows('Albums') && feed.albums.length > 0 && (
              <>
                <SectionHead title={filter === 'All' ? 'New albums' : 'Albums'} onSeeAll={filter === 'All' ? () => go('/categories') : undefined} />
                {filter === 'All' ? (
                  <Shelf>{feed.albums.slice(0, 8).map((a) => <AlbumCard key={a.name} album={a} onPress={() => openAlbum(a.name)} />)}</Shelf>
                ) : (
                  <Tiles>{feed.albums.map((a) => <AlbumCard key={a.name} album={a} width={half} onPress={() => openAlbum(a.name)} />)}</Tiles>
                )}
              </>
            )}

            {shows('Events') && (
              <>
                <SectionHead title="Events and tickets" onSeeAll={filter === 'All' && feed.events.length > 1 ? () => go('/events') : undefined} />
                <View style={{ paddingHorizontal: 16, gap: 12 }}>
                  {feed.events.length === 0 ? (
                    <View style={{ borderRadius: radius.card, backgroundColor: c.card, padding: 14, gap: 2 }}>
                      <Text weight={800} size={15}>No events yet</Text>
                      <Text weight={500} size={12} color="muted">When we host one, it shows here with its tickets.</Text>
                    </View>
                  ) : (
                    (filter === 'All' ? feed.events.slice(0, 1) : feed.events).map((e) => <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />)
                  )}
                </View>
              </>
            )}

            {shows('Art') && feed.art.length > 0 && (
              <>
                <SectionHead title="New art" onSeeAll={() => router.navigate('/art' as Href)} />
                {filter === 'All' ? (
                  <Shelf>{feed.art.map((a) => <ArtCard key={a.id} art={a} onPress={() => openArt(a.id)} />)}</Shelf>
                ) : (
                  <Tiles>{feed.art.map((a) => <ArtCard key={a.id} art={a} width={half} onPress={() => openArt(a.id)} />)}</Tiles>
                )}
              </>
            )}

            {shows('Furniture') && (feed.furniture.length > 0 || filter === 'Furniture') && (
              <>
                <SectionHead title="Furniture" onSeeAll={feed.furniture.length ? () => go('/furniture') : undefined} />
                {feed.furniture.length === 0 ? (
                  <Text color="muted" size={12} weight={500} style={{ paddingHorizontal: 16 }}>No furniture yet.</Text>
                ) : filter === 'All' ? (
                  <Shelf>{feed.furniture.map((f) => <FurnitureCard key={f.id} piece={f} onPress={() => openPiece(f.id)} />)}</Shelf>
                ) : (
                  <Tiles>{feed.furniture.map((f) => <FurnitureCard key={f.id} piece={f} width={half} onPress={() => openPiece(f.id)} />)}</Tiles>
                )}
              </>
            )}

            {filter === 'All' && feed.film ? (
              <>
                <SectionHead title="Film" />
                <FilmBanner film={feed.film} />
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

/** A sideways row. */
function Shelf({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{children}</ScrollView>;
}

/** Two columns, for one filter on its own. */
function Tiles({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 10 }}>{children}</View>;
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
