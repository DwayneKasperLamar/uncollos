import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArtImage } from '@/components/ArtImage';
import { Icon } from '@/components/icons';
import { Masonry } from '@/components/Masonry';
import { AiTag } from '@/components/Shaped';
import { AboutPiece, InStores } from '@/components/PieceInfo';
import { SizedPrint } from '@/components/SizedPrint';
import { Button, Chip, Field, Note, Text, money, tap } from '@/components/ui';
import { getArtwork, getMyCopies, listSimilar, quote } from '@/lib/api';
import { BASE_URL } from '@/lib/config';
import { getStoresFor } from '@/lib/http';
import { findMe, lastPosition, type Coords } from '@/lib/location';
import { useStore } from '@/lib/store';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { useTheme } from '@/lib/theme';
import { real } from '@/lib/text';
import { deliveryLine, loadFrames, loadShipping } from '@/lib/frames';
import type { Artwork, Frames, MyCopy, Quote, Recipe, ShippingArea, StoreHolding } from '@/lib/types';

const HERO_H = 440;
type Tile = { id: string; label: string; ratio: [number, number]; imageUrl?: string; thumbUrl?: string; art?: Artwork['art'] };

// A piece is sold two ways, framed and with no frame, each with its own sizes. Some let the buyer type a size instead.
const sizesOf = (a: Artwork, noFrame: boolean) => (noFrame ? a.plainSizes ?? [] : a.sizes);
const typedAllowed = (a: Artwork, noFrame: boolean) => !!a.custom && (noFrame ? a.custom.plain : a.custom.framed);
const sold = (a: Artwork, noFrame: boolean) => sizesOf(a, noFrame).length > 0 || typedAllowed(a, noFrame);
const startIndex = (a: Artwork, noFrame: boolean) => Math.max(0, Math.min(sizesOf(a, noFrame).length - 1, (noFrame ? a.plainDefaultSize : a.defaultSize) ?? 1));
/** The recipe's size fields for one of the listed sizes. With no list at all, 16 × 20 typed. */
const listedSize = (a: Artwork, noFrame: boolean, index: number) => {
  const [widthIn, heightIn] = sizesOf(a, noFrame)[index] ?? [16, 20];
  return { sizeIndex: sizesOf(a, noFrame)[index] ? index : 0, widthIn, heightIn };
};
const typedNumber = (text: string) => Math.round(Number(text.replace(',', '.')) * 10) / 10;
const feet = (inches: number) => Number((inches / 12).toFixed(1));

export default function ArtworkPage() {
  const { id, plain } = useLocalSearchParams<{ id: string; plain?: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { saved, toggleSaved, addToCart, cart, address, profile } = useStore();
  const [data, setData] = useState<{ id: string; art: Artwork | null; similar: Artwork[]; frames: Frames | null; delivery: ShippingArea[]; failed: boolean } | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [priced, setPriced] = useState<{ key: string; q: Quote | null } | null>(null);
  const [typed, setTyped] = useState<{ w: string; h: string } | null>(null);  // the "Your own size" boxes, when open
  const [added, setAdded] = useState(false);
  const [mine, setMine] = useState<MyCopy | null>(null);  // the copy of this piece the signed-in person already owns, if any
  const [holders, setHolders] = useState<StoreHolding[]>([]);  // partner stores that hold this exact piece, the ones in the buyer's state first
  const [slide, setSlide] = useState(0);  // which picture of the piece is showing at the top
  const pager = useRef<ScrollViewInstance>(null);
  const [here, setHere] = useState<Coords | null>(lastPosition());  // where this phone is, once the buyer allowed it
  const where = { state: address?.state ?? '', city: address?.city ?? '' };
  useEffect(() => {
    if (!BASE_URL) return;
    let live = true;
    getStoresFor(id, where.state, where.city, here).then((h) => { if (live) setHolders(h); }).catch(() => {});
    return () => { live = false; };
  }, [id, where.state, where.city, here]);

  useEffect(() => {
    let live = true;
    // The frame colours and styles are the server's to offer: the first colour is the default. Delivery lines are a bonus.
    Promise.all([getArtwork(id), listSimilar(id), loadFrames(), loadShipping().catch(() => [] as ShippingArea[])])
      .then(([a, s, f, d]) => {
        if (!live) return;
        setData({ id, art: a, similar: s, frames: f, delivery: d, failed: false });
        if (!a) return;
        // Framed to begin with, unless the person came from the art on its own, or it is only sold that way.
        const noFrame = sold(a, true) && (plain === '1' || !sold(a, false));
        const size = listedSize(a, noFrame, startIndex(a, noFrame));
        setTyped(sizesOf(a, noFrame).length ? null : { w: String(size.widthIn), h: String(size.heightIn) });
        setRecipe({ artworkId: a.id, noFrame, ...size, colour: f.colours[0]?.key ?? '', style: f.styles.find((x) => x.key === 'classic')?.key ?? f.styles[0]?.key ?? '' });
      })
      .catch(() => { if (live) setData({ id, art: null, similar: [], frames: null, delivery: [], failed: true }); });
    return () => { live = false; };
  }, [id, plain]);
  useEffect(() => {
    let live = true;
    getMyCopies().then((list) => { if (live) setMine(list.find((x) => x.artworkId === id) ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [id]);
  const typing = !!typed;
  const [visit, setVisit] = useState(0);  // coming back asks the price again
  useRefreshOnReturn(() => setVisit((v) => v + 1));
  useEffect(() => {
    if (!recipe || !data?.art || data.art.id !== recipe.artworkId) return;
    let live = true;
    const ask = () => quote(recipe).then((x) => { if (live) setPriced({ key: JSON.stringify(recipe), q: x }); }).catch(() => {});
    const wait = setTimeout(ask, typing ? 400 : 0);  // not once for every key pressed
    return () => { live = false; clearTimeout(wait); };
  }, [recipe, data, typing, visit]);

  const loaded = data && data.id === id ? data : null;
  const art = loaded ? loaded.art : undefined;
  const similar = loaded?.similar ?? [];
  const failed = !!loaded?.failed;
  const frames = loaded?.frames ?? { colours: [], styles: [] };
  const delivery = loaded?.delivery ?? [];
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const set = (patch: Partial<Recipe>) => { tap(); setAdded(false); setRecipe((r) => (r ? { ...r, ...patch } : r)); };

  if (art === undefined) {
    // Space first, no spinner and no words: the shape of the page is there at once and the picture fades in when it arrives.
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ height: HERO_H, backgroundColor: c.hero }} />
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 12 }}>
          <View style={{ height: 24, width: '62%', borderRadius: 8, backgroundColor: c.soft }} />
          <View style={{ height: 12, width: '38%', borderRadius: 6, backgroundColor: c.soft }} />
          <View style={{ height: 70, borderRadius: 14, backgroundColor: c.soft, marginTop: 10 }} />
        </View>
      </View>
    );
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
  const inStore = holders.some((h) => h.near);  // a store near the buyer holds it: they go there and pay the store
  const onlyInStores = art.left === 0 && holders.length > 0;  // every copy we sell is gone; only stores still have it
  const inCart = cart.some((l) => l.recipe.artworkId === art.id);  // one copy of a piece per person, so a piece is in the cart once
  const framed = !!art.framed;  // the frame is already in the picture: the app shows it as it is and never adds a second one
  const noFrame = !!recipe.noFrame;
  const sizes = sizesOf(art, noFrame);
  const size: [number, number] = [recipe.widthIn ?? 16, recipe.heightIn ?? 20];
  // The preview takes the shape of the chosen size. A framed picture whose art alone we do not have is shown as it is.
  const preview = noFrame || !framed || !!art.plainUrl;
  // That framed picture starts at the very top of the screen (behind the clock and the buttons) and runs edge to edge, whole.
  // The buttons have their own space under the picture, so they never sit on the frame.
  const ratio = art.ratio[0] / art.ratio[1];
  const above = preview ? insets.top + 20 : 0, below = 84;
  const heroH = preview ? HERO_H : Math.round(Math.min(screenW / ratio, screenH * 0.68)) + below;
  const fitH = heroH - above - below;
  const fitW = Math.min(screenW, fitH * ratio);
  // That picture has its own light background, so the icons on it are dark whatever the app's theme is.
  const onArt: 'artInk' | 'ink' = preview ? 'ink' : 'artInk';
  // The other slides: the framed photo (when the first is the preview) and the other pictures of the framed piece.
  const slides: Tile[] = noFrame ? [] : [
    ...(preview && framed && art.imageUrl ? [{ id: 'photo', label: 'Photo', ratio: art.ratio, imageUrl: art.imageUrl, thumbUrl: art.thumbUrl }] : []),
    ...(art.pictures ?? []),
  ];

  const limits = art.custom;
  const typedBad = !!typed && !!limits && [typed.w, typed.h].some((t) => !(typedNumber(t) >= limits.minIn && typedNumber(t) <= limits.maxIn));
  const current = priced?.key === JSON.stringify(recipe);
  const q = priced?.q ?? null;
  const ready = current && !!q && !typedBad;
  const artShape = art.plainRatio ?? art.ratio;
  const whiteLeft = preview && Math.abs(size[0] / size[1] - artShape[0] / artShape[1]) > 0.03;

  const toTop = () => { setSlide(0); pager.current?.scrollTo({ x: 0, animated: false }); };
  const chooseSize = (index: number) => { setTyped(null); set(listedSize(art, noFrame, index)); };
  const openTyped = () => { setTyped({ w: String(size[0]), h: String(size[1]) }); set({ sizeIndex: 0 }); };
  const type = (next: { w: string; h: string }) => {
    setTyped(next);
    setAdded(false);
    const w = typedNumber(next.w), h = typedNumber(next.h);
    if (limits && w >= limits.minIn && w <= limits.maxIn && h >= limits.minIn && h <= limits.maxIn) setRecipe((r) => (r ? { ...r, sizeIndex: 0, widthIn: w, heightIn: h } : r));
  };
  const switchTo = (next: boolean) => {
    if (next === noFrame) return;
    toTop();
    if (typed && typedAllowed(art, next)) { set({ noFrame: next }); return; }
    const same = sizesOf(art, next).findIndex((s) => s[0] === size[0] && s[1] === size[1]);
    const chosen = listedSize(art, next, same >= 0 ? same : startIndex(art, next));
    setTyped(sizesOf(art, next).length ? null : { w: String(chosen.widthIn), h: String(chosen.heightIn) });
    set({ noFrame: next, ...chosen });
  };
  const frameWords = noFrame ? 'No frame' : framed ? 'Included'
    : `${frames.styles.find((x) => x.key === recipe.style)?.label ?? recipe.style}, ${(frames.colours.find((x) => x.key === recipe.colour)?.label ?? recipe.colour).toLowerCase()}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {preview ? null : <StatusBar style="dark" />}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 130 }}>
        <View style={{ height: heroH, backgroundColor: preview ? c.hero : c.paper }}>
          {/* The flat picture is the first and main slide; the live 3D view (app/view3d) opens from the "3D view" chip. */}
          <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => setSlide(Math.round(e.nativeEvent.contentOffset.x / screenW))}>
            <View style={{ width: screenW, height: heroH, alignItems: 'center', justifyContent: 'center', paddingTop: above, paddingBottom: below }}>
              <Animated.View key={`${preview ? 'preview' : 'photo'}-${noFrame}-${art.id}`} entering={FadeIn.duration(300)}>
                {preview
                  ? <SizedPrint art={art} sizeIn={size} frame={noFrame ? null : { colour: framed ? 'black' : recipe.colour, style: framed ? 'classic' : recipe.style }} maxWidth={screenW - 90} maxHeight={fitH} />
                  : <View style={{ width: fitW, overflow: 'hidden' }}><ArtImage art={art} /></View>}
              </Animated.View>
            </View>
            {slides.map((p) => (
              <View key={p.id} style={{ width: screenW, height: heroH, alignItems: 'center', justifyContent: 'center', paddingTop: above, paddingBottom: below }}>
                <View style={{ width: Math.min(screenW, fitH * (p.ratio[0] / p.ratio[1])), overflow: 'hidden' }}><ArtImage art={{ imageUrl: p.imageUrl, thumbUrl: p.thumbUrl, ratio: p.ratio, title: `${art.title}, ${p.label}` }} /></View>
              </View>
            ))}
          </ScrollView>
          {slide === 0 && !noFrame && art.imageUrl && (
            <Pressable accessibilityRole="button" accessibilityLabel="Open the 3D view" hitSlop={10}
              onPress={() => { tap(); router.push({ pathname: '/view3d/[id]', params: { id: art.id, colour: recipe.colour, style: recipe.style, longIn: String(Math.max(size[0], size[1])), shortIn: String(Math.min(size[0], size[1])) } } as unknown as Href); }}
              style={{ position: 'absolute', bottom: 36, left: 12, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 8 }}>
              <Text size={12} weight={800} color="overInk">3D view</Text>
            </Pressable>
          )}
          {sold(art, true) ? <View pointerEvents="box-none" style={{ position: 'absolute', bottom: 30, left: 0, right: 0, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', backgroundColor: c.card, borderRadius: 999, padding: 4, borderWidth: 1, borderColor: c.line }}>
              {([[false, 'Framed'], [true, 'No frame']] as const).map(([value, label]) => {
                const can = sold(art, value), on = noFrame === value;
                return (
                  <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !can }} disabled={!can} onPress={() => switchTo(value)}
                    style={{ paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, backgroundColor: on ? c.primary : 'transparent' }}>
                    <Text size={12} weight={800} color={on ? 'onPrimary' : can ? 'ink' : 'off'}>{can ? label : `${label} · Soon`}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View> : null}
          {slides.length > 0 && (
            <>
              <View pointerEvents="none" style={{ position: 'absolute', bottom: below - 8, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
                {[null, ...slides].map((_, i) => <View key={i} style={{ width: i === slide ? 16 : 6, height: 6, borderRadius: 4, backgroundColor: i === slide ? c[onArt] : c.line }} />)}
              </View>
              <View pointerEvents="none" style={{ position: 'absolute', bottom: 40, right: 12, backgroundColor: c.over, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                <Text size={10} weight={800} color="overInk">{slide + 1} / {slides.length + 1}</Text>
              </View>
            </>
          )}
        </View>
        <View style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 18, gap: 18 }}>
          {slides.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[{ id: 'main', label: preview ? 'Preview' : 'Front', ratio: preview ? artShape : art.ratio, imageUrl: preview ? art.plainUrl ?? art.imageUrl : art.imageUrl, thumbUrl: preview ? art.plainThumbUrl ?? art.thumbUrl : art.thumbUrl, art: art.art }, ...slides].map((p: Tile, i) => (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Show ${p.label}`} accessibilityState={{ selected: slide === i }} onPress={() => { tap(); setSlide(i); pager.current?.scrollTo({ x: i * screenW, animated: true }); }} style={{ width: 62, alignItems: 'center', gap: 3 }}>
                  <View style={{ width: 62, height: 46, borderRadius: 9, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: slide === i ? c.ink : 'transparent', overflow: 'hidden' }}>
                    <View style={{ height: 38, aspectRatio: p.ratio[0] / p.ratio[1], maxWidth: 58 }}><ArtImage art={{ art: p.art, imageUrl: p.imageUrl, thumbUrl: p.thumbUrl, ratio: p.ratio, title: p.label }} small fill /></View>
                  </View>
                  <Text size={10} weight={slide === i ? 800 : 600} color={slide === i ? 'ink' : 'muted'}>{p.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <View style={{ gap: 3 }}>
            <Text weight={900} size={24} accessibilityRole="header" style={{ letterSpacing: -0.4 }}>{art.title}</Text>
            <Text color="muted" size={12}>{`by ${real(art.creatorName) ? art.creatorName : 'Uncollos'} · `}{art.category}</Text>
            {art.aiMade ? <AiTag inline /> : null}
            {art.editionSize ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <View style={{ backgroundColor: art.editionSize === 1 || art.left === 1 ? c.accent : c.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <Text size={11} weight={800} color={art.editionSize === 1 || art.left === 1 ? 'artInk' : 'ink'}>
                    {art.editionSize === 1 ? 'Single release' : art.left === 1 ? 'Last copy' : `Edition of ${art.editionSize}`}
                  </Text>
                </View>
                <Text size={11} weight={600} color="muted">
                  {art.editionSize === 1 ? 'One copy only, ever' : `${art.left ?? art.editionSize} of ${art.editionSize} left · one copy per person`}
                </Text>
              </View>
            ) : null}
          </View>

          <InStores holders={holders} onlyHere={art.left === 0} artworkId={art.id} buyerName={profile?.name ?? ''} located={!!here} onLocate={async () => { const p = await findMe(); if (p) setHere(p); return !!p; }} />
          <AboutPiece art={art} />

          <View style={{ flexDirection: 'row' }}>
            {[
              [`${size[0]} × ${size[1]}`, 'Size, inches'],
              [noFrame ? 'None' : framed ? 'Included' : `${recipe.style[0].toUpperCase()}${recipe.style.slice(1)}`, 'Frame'],
              [q?.readyInDays ? `${q.readyInDays} days` : 'To order', 'Made for you'],
            ].map(([v, l], i) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.line }}>
                <Text weight={800} size={13}>{v}</Text>
                <Text color="muted" size={10}>{l}</Text>
              </View>
            ))}
          </View>

          <View style={{ gap: 10 }}>
            <Group title="Size, inches">
              {sizes.map((s, i) => <Chip key={i} label={`${s[0]} × ${s[1]}`} on={!typed && size[0] === s[0] && size[1] === s[1]} onPress={() => chooseSize(i)} />)}
              <Chip label="Your own size" soon={!typedAllowed(art, noFrame)} on={!!typed} onPress={openTyped} />
            </Group>
            {typed && limits ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {([['Width, inches', 'w'], ['Height, inches', 'h']] as const).map(([label, key]) => (
                    <View key={key} style={{ flex: 1, gap: 4 }}>
                      <Text size={11} weight={700} color="muted">{label}</Text>
                      <Field value={typed[key]} onChangeText={(t) => type({ ...typed, [key]: t })} keyboardType="decimal-pad" maxLength={5} accessibilityLabel={label} selectTextOnFocus />
                    </View>
                  ))}
                </View>
                <Text size={12} weight={700} color={typedBad ? 'bad' : 'muted'}>
                  {typedBad ? `Each side can be ${limits.minIn} to ${limits.maxIn} inches.` : `That is ${feet(size[0])} × ${feet(size[1])} ft`}
                </Text>
              </View>
            ) : null}
            {current && !q && !typedBad ? <Text size={12} weight={700} color="bad">That size is not available. Choose another.</Text> : null}
            {whiteLeft ? <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>The art is kept whole. White fills the rest of this size.</Text> : null}
          </View>
          {noFrame ? (
            <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>The print on its own, with no frame.</Text>
          ) : framed ? (
            <Text color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>{preview && art.imageUrl ? 'Comes framed. Photo shows the frame.' : 'This picture already has its own frame, so it comes framed. Nothing is added.'}</Text>
          ) : (
            <>
          <Group title="Frame" gap={12}>
            {frames.colours.map((k) => (
              <Pressable key={k.key} accessibilityRole="button" accessibilityLabel={k.label} accessibilityState={{ selected: recipe.colour === k.key }} onPress={() => set({ colour: k.key })} style={{ alignItems: 'center', gap: 5 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: k.hex, borderWidth: 1, borderColor: c.line }}>
                  {recipe.colour === k.key && <View style={{ position: 'absolute', inset: -5, borderRadius: 25, borderWidth: 2, borderColor: c.ink }} />}
                </View>
                <Text size={10} color="muted" weight={600}>{k.label}</Text>
              </Pressable>
            ))}
          </Group>
          <Group title="Frame style">
            {frames.styles.map((s) => <Chip key={s.key} label={s.label} on={recipe.style === s.key} onPress={() => set({ style: s.key })} />)}
          </Group>
            </>
          )}

          <View style={{ gap: 6 }}>
            <Text weight={800} size={15}>About this piece</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {[...art.tags, art.category].map((t) => (
                <View key={t} style={{ backgroundColor: c.soft, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 }}><Text size={11} weight={600}>{t}</Text></View>
              ))}
            </View>
          </View>

          <View>
            <Text weight={800} size={15} style={{ marginBottom: 2 }}>Details</Text>
            {q && !typedBad && (
              <>
                <Kv k="Size" v={`${size[0]} × ${size[1]} in`} />
                <Kv k="Frame" v={frameWords} />
                {q.lines.map((l) => <Kv key={l.label} k={l.label} v={money(l.amount)} />)}
                <Kv k="Total" v={money(q.total)} bold />
              </>
            )}
          </View>
          {delivery.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text weight={800} size={15}>Delivery by Goyar</Text>
              {delivery.map((a) => <Text key={a.id} color="muted" size={12} weight={500} style={{ lineHeight: 18 }}>{deliveryLine(a, money)}</Text>)}
              <Text color="muted" size={11} weight={500}>Added to your total at checkout. Following your rider on a map is Soon.</Text>
            </View>
          )}
          <Note>Every piece is made to order. The price shown is for the size{framed || noFrame ? '' : ' and frame'} you chose, and it is checked again when you pay.</Note>

          <Pressable accessibilityRole="button" accessibilityLabel="Ask us about this piece" onPress={() => { tap(); router.push(`/chat/new?kind=art&subject=${encodeURIComponent(art.id)}&title=${encodeURIComponent(art.title)}` as Href); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Icon name="chat" size={19} color="artInk" /></View>
            <View style={{ flex: 1, gap: 1 }}>
              <Text weight={800} size={14}>Ask us about this piece</Text>
              <Text color="muted" size={11}>Frames, colours, sizes, delivery. A person answers.</Text>
            </View>
            <Icon name="next" size={18} color="muted" />
          </Pressable>

          <View style={{ gap: 12 }}>
            <Text weight={800} size={16}>More like this</Text>
            <Masonry items={similar} saved={saved} onOpen={(a) => router.push({ pathname: '/artwork/[id]', params: { id: a.id } })} onToggleSave={(a) => toggleSaved(a.id)} />
          </View>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', top: insets.top + 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => { tap(); goBack(); }} hitSlop={12} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={28} color={onArt} /></Pressable>
        <View style={{ width: 44, height: 44 }} />
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
        <Pressable accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from saved' : 'Save'} accessibilityState={{ selected: isSaved }} onPress={() => { tap(); toggleSaved(art.id); }} hitSlop={8}
          style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bookmark" size={30} fill={isSaved} />
        </Pressable>
        <Button
          label={mine ? `You own copy No. ${mine.copyNo}` : inStore ? 'In a store near you' : onlyInStores ? 'Only in partner stores' : inCart && !added ? 'In your cart' : added ? 'Added to cart' : 'Add to cart'}
          right={mine || inStore || onlyInStores || inCart || added ? undefined : typedBad ? '–' : !current ? '…' : q ? money(q.total) : '–'}
          disabled={!ready || !!mine || inStore || onlyInStores || (inCart && !added)}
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
