// Home's looks (templates), chosen in the Atelier: Classic (the room photos and rows, in the Home screen itself), Cards, Mosaic
// and Spotlight (from the pictures Dwayne sent, 2026-12-25). Every look shows only what the server sent in the feed.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useGo } from './HomeBlocks';
import { Icon, type IconName } from './icons';
import { GlassFill, Text, furniturePrice, tap } from './ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import type { ColorName } from '@/lib/tokens';
import type { Album, Artwork, Feed, HomeTemplate } from '@/lib/types';

const picture = (a: Artwork) => (a.framed && a.trimmedUrl ? a.trimmedUrl : a.thumbUrl ?? a.imageUrl) ?? '';
const firstName = (name?: string) => (name ?? '').trim().split(/\s+/)[0] ?? '';
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const shortDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? { day: '', month: '' } : { day: String(d.getDate()), month: d.toLocaleDateString([], { month: 'short' }) }; };

let pickedThisOpen: HomeTemplate | null = null;
/** The look to show: the server's choice, or (when staff let them take turns each time the app opens) one picked once per open. */
export function useLook(feed: Feed | null): HomeTemplate {
  const look = feed?.look;
  if (!look) return 'classic';
  if (look.eachOpen.length > 1) {
    if (!pickedThisOpen || !look.eachOpen.includes(pickedThisOpen)) pickedThisOpen = look.eachOpen[Math.floor(Math.random() * look.eachOpen.length)];
    return pickedThisOpen;
  }
  return look.template;
}

/** A round black button with an arrow or an icon, as on the flat cards. */
function Round({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }} hitSlop={6}
      style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.popInk, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={17} color="paper" />
    </Pressable>
  );
}

function Pill({ text, tone = 'paper' }: { text: string; tone?: ColorName }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: c[tone], borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
      <Text weight={700} size={11} color="popInk">{text}</Text>
    </View>
  );
}

// ---------------- Cards: big flat colour cards stacked one under another ----------------
export function CardsLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { profile } = useStore();
  const name = firstName(profile?.name);
  const next = feed.events[0];
  const newAlbums = feed.albums.filter((a) => a.isNew).length;
  const card = (colour: ColorName, children: React.ReactNode, delay: number) => (
    <Animated.View entering={FadeInDown.delay(delay).duration(500)} style={{ marginHorizontal: 16, borderRadius: 28, backgroundColor: c[colour], padding: 18, gap: 12 }}>{children}</Animated.View>
  );
  return (
    <View style={{ gap: 10 }}>
      {card('soft', (
        <>
          <Text weight={600} size={12} color="muted">{greeting()}{name ? `, ${name}` : ''}</Text>
          <Text weight={700} size={30} style={{ letterSpacing: -0.8, lineHeight: 35 }}>
            {feed.art.length ? <>There is <Text weight={900} size={30}>new art</Text> on the walls this week</> : <>Find art for <Text weight={900} size={30}>your walls</Text></>}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Pill text={`${feed.art.length} new pieces`} tone="card" />
            {newAlbums ? <Pill text={`${newAlbums} new ${newAlbums === 1 ? 'album' : 'albums'}`} tone="card" /> : null}
            <View style={{ flex: 1 }} />
            <Round icon="next" label="See all the art" onPress={to.allArt} />
          </View>
        </>
      ), 0)}
      {next ? (
        <Animated.View entering={FadeInDown.delay(90).duration(500)}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${next.title}, an event`} onPress={() => { tap(); to.event(next.id); }}
            style={{ marginHorizontal: 16, borderRadius: 24, backgroundColor: c.popCoral, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.popInk, alignItems: 'center', justifyContent: 'center' }}>
              <Text weight={900} size={15} color="paper">{shortDate(next.startsAt).day}</Text>
              <Text weight={700} size={9} color="paper" style={{ marginTop: -3 }}>{shortDate(next.startsAt).month}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text weight={800} size={15} color="popInk" lines={1}>{next.title}</Text>
              <Text weight={600} size={11} color="popInk" lines={1} style={{ opacity: 0.75 }}>{[next.venue, next.city].filter(Boolean).join(', ')}</Text>
            </View>
            <Icon name="ticket" size={20} color="popInk" />
          </Pressable>
        </Animated.View>
      ) : null}
      {feed.art.length ? card('popYellow', (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text weight={600} size={12} color="popInk">New art</Text>
            <Round icon="next" label="See all the art" onPress={to.allArt} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {feed.art.slice(0, 8).map((a) => (
              <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.title} onPress={() => { tap(); to.art(a.id); }} style={{ width: 104, gap: 6 }}>
                <View style={{ width: 104, height: 130, borderRadius: 16, overflow: 'hidden', backgroundColor: c.paper }}>
                  <Image source={{ uri: picture(a) }} contentFit={a.framed ? 'contain' : 'cover'} cachePolicy="memory-disk" style={{ flex: 1 }} />
                </View>
                <Text weight={700} size={11} color="popInk" lines={1}>{a.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ), 160) : null}
      {feed.albums.length ? card('popGreen', (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text weight={600} size={12} color="popInk">Albums</Text>
            <Text weight={600} size={12} color="popInk">{feed.albums.length}</Text>
          </View>
          {feed.albums.slice(0, 3).map((al) => <AlbumRow key={al.name} album={al} onPress={() => to.album(al.name)} />)}
        </>
      ), 230) : null}
      {feed.furniture.length ? card('popBlue', (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text weight={600} size={12} color="popInk">Furniture</Text>
              <Text weight={800} size={20} color="popInk">Made for you, once you order</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={feed.furniture[0].name} onPress={() => { tap(); to.furniture(feed.furniture[0].id); }}
            style={{ height: 190, borderRadius: 20, overflow: 'hidden', backgroundColor: c.paper }}>
            <Image source={{ uri: feed.furniture[0].pictures[0].thumbUrl ?? feed.furniture[0].pictures[0].imageUrl }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
            <View style={{ position: 'absolute', left: 10, bottom: 10 }}><Pill text={`${feed.furniture[0].name} · ${furniturePrice(feed.furniture[0].price)}`} /></View>
          </Pressable>
        </>
      ), 300) : null}
    </View>
  );
}

function AlbumRow({ album, onPress }: { album: Album; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${album.name}, ${album.count} pieces`} onPress={() => { tap(); onPress(); }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.popCream, borderRadius: 18, padding: 10 }}>
      <View style={{ flexDirection: 'row' }}>
        {album.covers.slice(0, 3).map((u, i) => (
          <View key={u} style={{ width: 34, height: 34, borderRadius: 17, overflow: 'hidden', borderWidth: 2, borderColor: c.popCream, marginLeft: i ? -12 : 0, backgroundColor: c.paper }}>
            <Image source={{ uri: u }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }}>
        <Text weight={800} size={14} color="popInk" lines={1}>{album.name}</Text>
        <Text weight={600} size={11} color="popInk" style={{ opacity: 0.7 }}>{album.count} pieces{album.isNew ? ' · New' : ''}</Text>
      </View>
      <Icon name="next" size={18} color="popInk" />
    </Pressable>
  );
}

// ---------------- Mosaic: a two-column wall of pictures, stacks and notes ----------------
type Tile = { key: string; kind: 'stack' | 'photo' | 'note' | 'colour'; h: number; onPress: () => void; covers?: string[]; uri?: string; title: string; line?: string };

export function MosaicLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { saved } = useStore();
  const { width } = useWindowDimensions();
  const colW = Math.floor((width - 16 * 2 - 10) / 2);
  const tiles: Tile[] = [];
  const albums = feed.albums.slice(0, 4), art = feed.art.slice(0, 6);
  // Mixed the way the picture does it: a stack, a photo, a note, a photo, a colour note...
  albums.forEach((al, i) => {
    tiles.push({ key: `s${al.name}`, kind: 'stack', h: colW * 1.0, covers: al.covers, title: al.name, line: `${al.count} pieces`, onPress: () => to.album(al.name) });
    if (art[i * 2]) tiles.push({ key: `p${art[i * 2].id}`, kind: 'photo', h: colW * 0.95, uri: picture(art[i * 2]), title: art[i * 2].title, onPress: () => to.art(art[i * 2].id) });
    if (i === 0) tiles.push({ key: 'note-new', kind: 'colour', h: colW * 0.9, title: 'New art arrives every week', line: 'Tap to see it all', onPress: to.allArt });
    else tiles.push({ key: `n${al.name}`, kind: 'note', h: colW * 0.62, title: al.name, line: al.isNew ? 'A new album, just hung.' : `${al.count} pieces, framed to order.`, onPress: () => to.album(al.name) });
    if (art[i * 2 + 1]) tiles.push({ key: `p${art[i * 2 + 1].id}`, kind: 'photo', h: colW * 1.15, uri: picture(art[i * 2 + 1]), title: art[i * 2 + 1].title, onPress: () => to.art(art[i * 2 + 1].id) });
  });
  if (!albums.length) art.forEach((a) => tiles.push({ key: `p${a.id}`, kind: 'photo', h: colW * 1.1, uri: picture(a), title: a.title, onPress: () => to.art(a.id) }));
  const cols: Tile[][] = [[], []], heights = [0, 0];
  tiles.forEach((t) => { const i = heights[0] <= heights[1] ? 0 : 1; cols[i].push(t); heights[i] += t.h + 10; });

  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.popGreen, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, shadowColor: c.popGreen, shadowOpacity: 0.6, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, elevation: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="bookmark" size={13} color="popInk" /><Text weight={800} size={12} color="popInk">{saved.length}</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="art" size={13} color="popInk" /><Text weight={800} size={12} color="popInk">{feed.art.length}</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="ticket" size={13} color="popInk" /><Text weight={800} size={12} color="popInk">{feed.events.length}</Text></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
        {cols.map((col, ci) => (
          <View key={ci} style={{ width: colW, gap: 10 }}>
            {col.map((t, i) => <MosaicTile key={t.key} tile={t} width={colW} delay={(i * 2 + ci) * 70} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

function MosaicTile({ tile: t, width, delay }: { tile: Tile; width: number; delay: number }) {
  const { c } = useTheme();
  const body = () => {
    if (t.kind === 'stack') {
      const covers = (t.covers ?? []).slice(0, 3);
      return (
        <View style={{ flex: 1 }}>
          {covers.map((u, i) => (
            <View key={u} style={{ position: 'absolute', left: width * (0.04 + i * 0.1), top: 6 + i * 10, width: width * 0.72, height: t.h * 0.74, borderRadius: 18, overflow: 'hidden', borderWidth: 3, borderColor: c.paper, backgroundColor: c.soft, transform: [{ rotate: `${(i - 1) * 7}deg` }] }}>
              <Image source={{ uri: u }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1 }} />
            </View>
          ))}
          <View style={{ position: 'absolute', left: 4, bottom: 0, right: 4 }}>
            <Text weight={800} size={13} lines={1}>{t.title}</Text>
            <Text weight={600} size={11} color="muted">{t.line}</Text>
          </View>
        </View>
      );
    }
    if (t.kind === 'photo') return <Image source={{ uri: t.uri }} contentFit="cover" cachePolicy="memory-disk" style={{ flex: 1, borderRadius: 22 }} accessibilityLabel={t.title} />;
    const colour = t.kind === 'colour';
    return (
      <View style={{ flex: 1, borderRadius: 22, backgroundColor: colour ? c.popGreen : c.card, padding: 14, justifyContent: colour ? 'flex-end' : 'space-between', borderWidth: colour ? 0 : 1, borderColor: c.line }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="smile" size={13} color="artInk" /></View>
          <Text weight={700} size={12} color={colour ? 'popInk' : 'ink'}>Uncollos</Text>
        </View>
        <Text weight={colour ? 800 : 600} size={colour ? 20 : 14} color={colour ? 'popInk' : 'ink'} style={{ lineHeight: colour ? 24 : 19, marginTop: colour ? 10 : 6 }}>{colour ? t.title : t.line}</Text>
        {colour ? <Text weight={600} size={11} color="popInk" style={{ opacity: 0.7, marginTop: 4 }}>{t.line}</Text> : <Text weight={600} size={11} color="muted">{t.title}</Text>}
      </View>
    );
  };
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(450)}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.title} onPress={() => { tap(); t.onPress(); }} style={({ pressed }) => ({ height: t.h, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        {body()}
      </Pressable>
    </Animated.View>
  );
}

// ---------------- Spotlight: one large card at a time that you swipe, with glass buttons ----------------
export function SpotlightLook({ feed }: { feed: Feed }) {
  const { c } = useTheme();
  const to = useGo();
  const { saved, toggleSaved } = useStore();
  const { width } = useWindowDimensions();
  const cardW = Math.round(width * 0.78), cardH = Math.round(cardW * 1.28), gap = 12;
  const pieces = feed.art.slice(0, 8);
  const [at, setAt] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (pieces.length < 2) return;
    const timer = setTimeout(() => {
      const next = (at + 1) % pieces.length;
      scroller.current?.scrollTo({ x: next * (cardW + gap), animated: true });
      setAt(next);
    }, 5000);
    return () => clearTimeout(timer);
  }, [at, pieces.length, cardW]);

  return (
    <View style={{ gap: 14 }}>
      {feed.events.length || feed.albums.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
          {feed.events.slice(0, 4).map((e) => (
            <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={e.title} onPress={() => { tap(); to.event(e.id); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 16, borderRadius: 18 }}>
              <GlassFill round={18} />
              <Text weight={800} size={14} lines={1}>{e.title}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="ticket" size={13} color="muted" /><Text weight={600} size={11} color="muted">{shortDate(e.startsAt).day} {shortDate(e.startsAt).month}</Text></View>
            </Pressable>
          ))}
          {feed.albums.slice(0, 6).map((al) => (
            <Pressable key={al.name} accessibilityRole="button" accessibilityLabel={al.name} onPress={() => { tap(); to.album(al.name); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingLeft: 6, paddingRight: 16, borderRadius: 18 }}>
              <GlassFill round={18} />
              {al.covers[0] ? <Image source={{ uri: al.covers[0] }} contentFit="cover" style={{ width: 40, height: 40, borderRadius: 13 }} /> : null}
              <Text weight={800} size={14} lines={1}>{al.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text weight={900} size={22} style={{ letterSpacing: -0.5 }}>Browse art</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="See all the art" onPress={() => { tap(); to.allArt(); }} hitSlop={8}><Icon name="grid" size={20} /></Pressable>
      </View>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + gap} decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: (width - cardW) / 2, gap }}
        onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / (cardW + gap)))}>
        {pieces.map((a, i) => {
          const isSaved = saved.includes(a.id);
          return (
            <Pressable key={a.id} accessibilityRole="button" accessibilityLabel={a.title} onPress={() => { tap(); to.art(a.id); }}
              style={{ width: cardW, height: cardH, borderRadius: 30, overflow: 'hidden', backgroundColor: c.soft, opacity: i === at ? 1 : 0.75, transform: [{ scale: i === at ? 1 : 0.94 }] }}>
              <Image source={{ uri: picture(a) }} contentFit={a.framed ? 'contain' : 'cover'} cachePolicy="memory-disk" style={{ flex: 1 }} />
              <View style={{ position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
                <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} onPress={() => { tap(); toggleSaved(a.id); }}
                  style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.scrim }}>
                  <Icon name="heart" size={19} color="scrimInk" fill={isSaved} />
                </Pressable>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.scrim }}><Icon name="next" size={19} color="scrimInk" /></View>
              </View>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingTop: 30, backgroundColor: c.scrim, alignItems: 'center', gap: 4 }}>
                <Text weight={900} size={24} color="scrimInk" align="center" lines={2} style={{ letterSpacing: -0.5, lineHeight: 28 }}>{a.title}</Text>
                <Text weight={600} size={12} color="scrimInk" style={{ opacity: 0.8 }}>{a.category}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
