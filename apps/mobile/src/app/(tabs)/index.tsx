import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { FilmBanner } from '@/components/FilmBanner';
import { Events, HomeBlocks, useGo } from '@/components/HomeBlocks';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { ArtHero, ArtPoster, BagButton, SectionHead } from '@/components/Shop';
import { Button, GlassFill, Text, tap } from '@/components/ui';
import { getFeed, listArtworks } from '@/lib/api';
import { navScroll } from '@/lib/nav';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork, Feed } from '@/lib/types';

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
      style={{ marginHorizontal: 16, height: 46, borderRadius: radius.pill, backgroundColor: c.soft, borderWidth: 1.5, borderColor: c.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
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

/** Home when staff have not arranged it: the newest art as a swipeable hero, events and tickets in a flat yellow card, a row of new art, then all the art. */
function Automatic({ feed }: { feed: Feed }) {
  const to = useGo();
  const hero = feed.art.slice(0, 5);
  const row = feed.art.slice(5);
  return (
    <View style={{ gap: 18 }}>
      {feed.film ? <FilmBanner film={feed.film} /> : <ArtHero arts={hero} onOpen={to.art} />}
      <Events title="Events and tickets" events={feed.events.slice(0, 3)} />
      {row.length > 0 && (
        <>
          <SectionHead title="New art" onSeeAll={to.allArt} />
          <Shelf>{row.map((a) => <ArtPoster key={a.id} art={a} onPress={() => to.art(a.id)} />)}</Shelf>
        </>
      )}
    </View>
  );
}

/** A sideways row. */
function Shelf({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>{children}</ScrollView>;
}
