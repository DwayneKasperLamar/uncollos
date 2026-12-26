import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Image, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { FilmBanner } from '@/components/FilmBanner';
import { Events, HomeBlocks, useGo } from '@/components/HomeBlocks';
import { CardsLook, MosaicLook, SpotlightLook, useLook } from '@/components/HomeLooks';
import { BentoLook, FestiveLook, GalleryWallLook, MagazineLook, NightLook, RibbonLook } from '@/components/MoreLooks';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { Screen } from '@/components/Screen';
import { RoomHero } from '@/components/RoomHero';
import { ArtPoster, BagButton, SectionHead } from '@/components/Shop';
import { Button, GlassFill, Text, tap } from '@/components/ui';
import { getFeed, listArtworks } from '@/lib/api';
import { getInbox } from '@/lib/me';
import { navScroll } from '@/lib/nav';
import { useStore } from '@/lib/store';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork, Feed, HomeTemplate } from '@/lib/types';

/** Home. Staff pick its look (one of ten, or by the clock and the calendar) and arrange blocks in the Atelier; with no block switched on,
 *  Classic builds itself from what is new and the other looks show only their own top part.
 *  After that comes all the art in two columns, which keeps loading, unless staff switched that off. */
export default function Home() {
  const { c } = useTheme();
  const to = useGo();
  const { saved, toggleSaved } = useStore();
  const [feed, setFeed] = useState<Feed | null>(null);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [unread, setUnread] = useState(0); // the dot on the bell
  const [more, setMore] = useState<{ items: Artwork[]; next: number | null; loading: boolean }>({ items: [], next: null, loading: false });
  const asking = useRef(false);
  const look = useLook(feed); // the template staff chose in the Atelier

  const load = useCallback(() =>
    Promise.all([getFeed(), listArtworks().catch(() => null)])
      .then(([f, page]) => { setFeed(f); setOffline(false); setMore({ items: page?.items ?? [], next: page?.next ?? null, loading: false }); })
      .catch(() => setOffline(true))
      .finally(() => setRefreshing(false)), []);
  useEffect(() => { void load(); }, [load]);
  useFocusEffect(useCallback(() => { getInbox().then((box) => setUnread(box.unread)).catch(() => {}); }, []));
  useRefreshOnReturn(() => {
    Promise.all([getFeed(), listArtworks()]).then(([f, page]) => {
      setFeed(f);
      setOffline(false);
      setMore((m) => {
        if (m.items.length <= page.items.length) return { items: page.items, next: page.next, loading: false };
        const now = new Map(page.items.map((a) => [a.id, a]));
        return { ...m, items: m.items.map((a) => now.get(a.id) ?? a) };
      });
    }).catch(() => {}); // what is on screen stays
  });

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
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notifications, new' : 'Notifications'} onPress={() => { tap(); to.go('/inbox'); }} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
            <GlassFill round={20} />
            <View pointerEvents="none"><Icon name="bell" size={19} /></View>
            {unread ? <View pointerEvents="none" style={{ position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: c.accent }} /> : null}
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
              <LookTop look={look} feed={feed} />
              {feed.blocks?.length ? <HomeBlocks blocks={feed.blocks} /> : look === 'classic' ? <Automatic feed={feed} /> : null}
              {endless && more.items.length > 0 ? <SectionHead title="Keep looking" onSeeAll={to.allArt} /> : null}
            </View>
          }
        />
      )}
    </Screen>
  );
}

const LOOKS = { cards: CardsLook, mosaic: MosaicLook, spotlight: SpotlightLook, gallery: GalleryWallLook, ribbon: RibbonLook, magazine: MagazineLook, night: NightLook, festive: FestiveLook, bento: BentoLook } as const;

/** The top part a look draws itself. Classic has none: it is staff's blocks, or the automatic Home. */
function LookTop({ look, feed }: { look: HomeTemplate; feed: Feed }) {
  const Top = look === 'classic' ? null : LOOKS[look];
  return Top ? <Top feed={feed} /> : null;
}

/** Home when staff have not arranged it: pictures of real walls as a swipeable hero, events and tickets in a flat yellow card, a row of new art, then all the art. */
function Automatic({ feed }: { feed: Feed }) {
  const to = useGo();
  const row = feed.art;
  return (
    <View style={{ gap: 18 }}>
      {feed.film ? <FilmBanner film={feed.film} /> : <RoomHero />}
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
