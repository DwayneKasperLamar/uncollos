import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import { Text, tap } from './ui';
import { showNav, useNavHidden } from '@/lib/nav';
import { getMe, type Me } from '@/lib/staff';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

// The floating menu. A pill with the six places you use most, and a + beside it that opens a card of everything else.
// Like Vulttra's: the pill slides away while you scroll down and returns when you scroll up.
const PILL: { href: Href; path: string; icon: IconName; label: string }[] = [
  { href: '/', path: '/', icon: 'home', label: 'Home' },
  { href: '/art' as Href, path: '/art', icon: 'art', label: 'Art' },
  { href: '/furniture' as Href, path: '/furniture', icon: 'armchair', label: 'Furniture' },
  { href: '/search', path: '/search', icon: 'search', label: 'Search' },
  { href: '/saved', path: '/saved', icon: 'bookmark', label: 'Saved' },
  { href: '/you', path: '/you', icon: 'user', label: 'You' },
];

type Tile = { key: string; icon: IconName; label: string; href?: Href; soon?: boolean; count?: number };

export function FloatingNav() {
  const { c } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { cart } = useStore();
  // The card is open only on the screen it was opened on, so any change of screen shuts it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const setOpen = (on: boolean | ((was: boolean) => boolean)) => setOpenAt((typeof on === 'function' ? on(open) : on) ? path : null);
  const [staff, setStaff] = useState<Me | null>(null);
  const hidden = useNavHidden();

  const cell = Math.min(44, Math.floor((width - 28 - 44 - 8 - 12) / PILL.length));
  const bottom = Math.max(insets.bottom, 12) + 2;

  useEffect(() => { showNav(); }, [path]); // a new screen starts with the menu showing
  // Only staff get an answer; everyone else is told "not found", so the Atelier tile never shows for them.
  useEffect(() => { if (open) getMe().then(setStaff); }, [open]);

  const away = useSharedValue(0);
  useEffect(() => { away.value = withTiming(hidden && !open ? 1 : 0, { duration: 220 }); }, [hidden, open, away]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: away.value * 110 }], opacity: 1 - away.value }));

  const count = cart.reduce((a, l) => a + l.qty, 0);
  const tiles: Tile[] = [
    { key: 'cart', icon: 'bag', label: 'Cart', href: '/cart', count },
    { key: 'orders', icon: 'box', label: 'Orders', href: '/orders' as Href },
    { key: 'address', icon: 'pin', label: 'Delivery address', href: '/address' as Href },
    { key: 'look', icon: 'moon', label: 'Appearance', href: '/appearance' },
    { key: 'bell', icon: 'bell', label: 'Notifications', href: '/notification-settings' },
    { key: 'help', icon: 'help', label: 'Help · Soon', soon: true },
    ...(staff ? [{ key: 'atelier', icon: 'shield' as IconName, label: 'Atelier', href: '/atelier' as Href }] : []),
  ];

  const go = (href: Href) => { tap(); setOpen(false); router.navigate(href); };
  const shadow = { shadowColor: c.shadow, shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 } as const;

  return (
    <>
      {open && <Pressable accessibilityLabel="Close the menu" onPress={() => setOpen(false)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.over }} />}
      {open && (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: bottom + 44 + 12, alignItems: 'center' }}>
          <View style={{ width: '92%', borderRadius: 26, padding: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
            <Text weight={800} size={11} color="muted" style={{ marginBottom: 12, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 1 }}>Menu</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
              {tiles.map((t, i) => (
                <Animated.View key={t.key} entering={FadeInDown.delay(i * 35).springify().damping(16)} style={{ width: '33.33%', alignItems: 'center', gap: 6 }}>
                  <Pressable
                    accessibilityRole="button" accessibilityLabel={t.label} accessibilityState={{ disabled: !!t.soon }} disabled={t.soon || !t.href}
                    onPress={() => t.href && go(t.href)}
                    style={({ pressed }) => ({ width: 58, height: 58, borderRadius: 18, backgroundColor: t.key === 'atelier' ? c.glassAccent : c.soft, alignItems: 'center', justifyContent: 'center', opacity: t.soon ? 0.45 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}
                  >
                    <Icon name={t.icon} size={24} />
                    {!!t.count && (
                      <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
                        <Text weight={800} size={10} color="onPrimary">{t.count}</Text>
                      </View>
                    )}
                  </Pressable>
                  <Text weight={700} size={11} align="center" color={t.soon ? 'muted' : 'ink'} lines={2}>{t.label}</Text>
                </Animated.View>
              ))}
            </View>
          </View>
        </View>
      )}

      <Animated.View pointerEvents={hidden && !open ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 0, right: 0, bottom, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, slide]}>
        <View style={[{ flexDirection: 'row', padding: 5, borderRadius: 999, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }, shadow]}>
          {PILL.map((t) => {
            const on = t.path === path;
            return (
              <Pressable key={t.label} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => go(t.href)}
                style={{ width: cell, height: cell, borderRadius: cell / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.glassAccent : 'transparent', opacity: on ? 1 : 0.7 }}>
                <Icon name={t.icon} size={22} />
              </Pressable>
            );
          })}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Close the menu' : 'Open the menu'} onPress={() => { tap(); setOpen((o) => !o); }} hitSlop={8}
          style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: open ? c.accent : c.line }, shadow]}>
          <Icon name={open ? 'close' : 'plus'} size={22} />
        </Pressable>
      </Animated.View>
    </>
  );
}
