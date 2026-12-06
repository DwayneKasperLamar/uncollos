import { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { usePathname, useRouter, type Href } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import { GlassFill, tap } from './ui';
import { useTheme } from '@/lib/theme';

// The floating, see-through tab bar like recent iOS: a pill of three icons and a round search button.
// On Android the blur needs extra wiring (a BlurTargetView), so for now it is a see-through dark pill there.
const TABS: { href: Href; path: string; icon: IconName; label: string }[] = [
  { href: '/', path: '/', icon: 'home', label: 'Home' },
  { href: '/events' as Href, path: '/events', icon: 'ticket', label: 'Events' },
  { href: '/saved', path: '/saved', icon: 'heart', label: 'Saved' },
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

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <BlurView intensity={Platform.OS === 'ios' || Platform.OS === 'web' ? 45 : 0} tint="dark" style={{ borderRadius: 999, overflow: 'hidden', backgroundColor: c.nav, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
        <View style={{ flexDirection: 'row', padding: 5 }}>
          {TABS.map((t, i) => (
            <Pressable key={t.label} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: active === i }} onPress={() => { tap(); router.navigate(t.href); }}
              style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center', opacity: active === i ? 1 : 0.62 }}>
              <Icon name={t.icon} size={22} color="navInk" />
            </Pressable>
          ))}
          {active >= 0 && (
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 5, bottom: 6, width: CELL, alignItems: 'center' }, dot]}>
              <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.navInk }} />
            </Animated.View>
          )}
        </View>
      </BlurView>
      {onSearch ? (
        <View style={{ width: 60, height: 60, borderRadius: 30 }}>
          <GlassFill accent round={30} />
          <Pressable accessibilityRole="button" accessibilityLabel="Search" accessibilityState={{ selected: true }} onPress={() => tap()} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View pointerEvents="none"><Icon name="search" size={22} /></View>
          </Pressable>
        </View>
      ) : (
        <BlurView intensity={Platform.OS === 'ios' || Platform.OS === 'web' ? 45 : 0} tint="dark" style={{ width: 60, height: 60, borderRadius: 30, overflow: 'hidden', backgroundColor: c.nav, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => { tap(); router.navigate('/search'); }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="search" size={22} color="navInk" />
          </Pressable>
        </BlurView>
      )}
    </View>
  );
}
