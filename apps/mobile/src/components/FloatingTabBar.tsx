import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import { tap } from './ui';
import { showNav, useNavHidden } from '@/lib/nav';
import { useTheme } from '@/lib/theme';

// The floating tab bar: just icons, no pill behind them. It slides away while you scroll down and returns when you scroll up.
const TABS: { href: Href; path: string; icon: IconName; label: string }[] = [
  { href: '/', path: '/', icon: 'home', label: 'Home' },
  { href: '/events' as Href, path: '/events', icon: 'ticket', label: 'Events' },
  { href: '/saved', path: '/saved', icon: 'bookmark', label: 'Saved' },
  { href: '/you', path: '/you', icon: 'user', label: 'You' },
];
const CELL = 50;

export function FloatingTabBar() {
  const { c } = useTheme();
  const router = useRouter();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const active = TABS.findIndex((t) => t.path === path);
  const onSearch = path === '/search';
  const x = useSharedValue(Math.max(active, 0) * CELL);
  useEffect(() => { if (active >= 0) x.value = withSpring(active * CELL, { damping: 14, stiffness: 180 }); }, [active, x]);
  const dot = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const hidden = useNavHidden();
  useEffect(() => { showNav(); }, [path]); // a new screen always starts with the bar showing
  const away = useSharedValue(0);
  useEffect(() => { away.value = withTiming(hidden ? 1 : 0, { duration: 220 }); }, [hidden, away]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: away.value * 110 }], opacity: 1 - away.value }));

  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, slide]}>
      <View style={{ flexDirection: 'row', padding: 5 }}>
        {TABS.map((t, i) => (
          <Pressable key={t.label} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active === i }} onPress={() => { tap(); router.navigate(t.href); }}
            style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center', opacity: active === i ? 1 : 0.7 }}>
            <Icon name={t.icon} size={24} halo="bg" />
          </Pressable>
        ))}
        {active >= 0 && (
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 5, bottom: 6, width: CELL, alignItems: 'center' }, dot]}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.accent }} />
          </Animated.View>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Search" accessibilityState={{ selected: onSearch }} onPress={() => { tap(); router.navigate('/search'); }} style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center', opacity: onSearch ? 1 : 0.7 }}>
        <Icon name="search" size={24} halo="bg" />
      </Pressable>
    </Animated.View>
  );
}
