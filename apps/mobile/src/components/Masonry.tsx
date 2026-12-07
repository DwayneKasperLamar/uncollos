import { type ReactElement } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ArtImage } from './ArtImage';
import { ArtPicture } from './Shaped';
import { Icon } from './icons';
import { Text, money, tap } from './ui';
import { navScroll } from '@/lib/nav';
import { useTheme } from '@/lib/theme';
import { radius } from '@/lib/tokens';
import type { Artwork, Example } from '@/lib/types';

// Two columns of different heights, like Pinterest. Built on FlashList: only the cards near the screen exist at any moment, so a
// long shop scrolls smoothly and does not use up the phone's memory (a plain ScrollView would load every picture at once).
// It is the scroll view itself, so a screen puts it where the list goes and does NOT wrap it in a ScrollView.
const GAP = 8;
const SIDE = 12;

type GridProps<T> = {
  items: T[];
  renderCard: (item: T) => ReactElement;
  /** Asked for the next page when the person nears the end. */
  onEndReached?: () => void;
  /** Show a small spinner at the end while the next page loads. */
  loadingMore?: boolean;
  /** Pull down to refresh. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Space left at the bottom so the floating tab bar never covers the last row. */
  bottomPad?: number;
  tapsKeepKeyboard?: boolean;
  /** Shown above the first row, scrolling with the pictures (for example the events on Home). */
  header?: ReactElement | null;
  /** The header runs the full width of the screen (it has its own margins). */
  edgeHeader?: boolean;
};

function Grid<T extends { id: string }>({ items, renderCard, onEndReached, loadingMore, refreshing, onRefresh, bottomPad = 120, tapsKeepKeyboard, header, edgeHeader }: GridProps<T>) {
  const { c } = useTheme();
  return (
    <FlashList
      data={items}
      numColumns={2}
      masonry
      optimizeItemArrangement
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <View style={{ paddingHorizontal: GAP / 2, paddingBottom: 14 }}>{renderCard(item)}</View>}
      contentContainerStyle={{ paddingHorizontal: SIDE - GAP / 2, paddingTop: 4, paddingBottom: bottomPad }}
      showsVerticalScrollIndicator={false}
      onScroll={navScroll}
      scrollEventThrottle={16}
      ListHeaderComponent={header && edgeHeader ? <View style={{ marginHorizontal: GAP / 2 - SIDE, marginBottom: 6 }}>{header}</View> : header}
      onEndReached={onEndReached}
      onEndReachedThreshold={1.2}
      keyboardShouldPersistTaps={tapsKeepKeyboard ? 'handled' : undefined}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.muted} colors={[c.muted]} /> : undefined}
      ListFooterComponent={loadingMore ? <View style={{ paddingVertical: 18 }}><ActivityIndicator color={c.muted} /></View> : null}
    />
  );
}

export function Masonry({ items, saved, onOpen, onToggleSave, ...rest }: { items: Artwork[]; saved: string[]; onOpen: (a: Artwork) => void; onToggleSave: (a: Artwork) => void } & Omit<GridProps<Artwork>, 'items' | 'renderCard'>) {
  return <Grid items={items} renderCard={(a) => <Card art={a} saved={saved.includes(a.id)} onOpen={() => onOpen(a)} onToggleSave={() => onToggleSave(a)} />} {...rest} />;
}

function Card({ art, saved, onOpen, onToggleSave }: { art: Artwork; saved: boolean; onOpen: () => void; onToggleSave: () => void }) {
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${art.title}, from ${money(art.fromPrice)}`} onPress={onOpen} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <ArtPicture art={art} />
        <Text weight={700} size={12} style={{ marginTop: 6 }} lines={1}>{art.title}</Text>
        <Text weight={500} size={11} color="muted">from {money(art.fromPrice)}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `Remove ${art.title} from saved` : `Save ${art.title}`}
        accessibilityState={{ selected: saved }}
        onPress={() => { tap(); onToggleSave(); }}
        hitSlop={8}
        style={{ position: 'absolute', top: 7, right: 7, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
      >
        <View pointerEvents="none"><Icon name="bookmark" size={20} color="navInk" halo="artInk" fill={saved} /></View>
      </Pressable>
    </View>
  );
}

// The same two uneven columns for examples (mock-ups): just the picture, no price and no save button, because
// an example is not a product.
export function ExampleMasonry({ items, onOpen, ...rest }: { items: Example[]; onOpen: (e: Example) => void } & Omit<GridProps<Example>, 'items' | 'renderCard'>) {
  const { c } = useTheme();
  return (
    <Grid
      items={items}
      renderCard={(e) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`Example: ${e.title}`} onPress={() => onOpen(e)} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <View style={{ borderRadius: radius.card, overflow: 'hidden', backgroundColor: c.soft }}>
            <ArtImage art={e} small />
          </View>
        </Pressable>
      )}
      {...rest}
    />
  );
}
