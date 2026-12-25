import { useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import { FloatingNav } from '@/components/FloatingNav';
import { BlurTarget } from '@/lib/blur';

// The phone's own tab bar is hidden; FloatingNav draws the floating one over the screens.
// The screens sit inside a BlurTargetView so the glass menu can blur them on Android (Expo SDK 58).
export default function TabsLayout() {
  const target = useRef<ComponentRef<typeof View> | null>(null);
  return (
    <BlurTarget.Provider value={target}>
      <View style={{ flex: 1 }}>
        <BlurTargetView ref={target} style={{ flex: 1 }}>
          <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: 'none' }, sceneStyle: { backgroundColor: 'transparent' } }}>
            <Tabs.Screen name="index" />
            <Tabs.Screen name="art" />
            <Tabs.Screen name="furniture" />
            <Tabs.Screen name="memes" />
            <Tabs.Screen name="events" />
            <Tabs.Screen name="saved" />
            <Tabs.Screen name="you" />
            <Tabs.Screen name="search" />
          </Tabs>
        </BlurTargetView>
        <FloatingNav />
      </View>
    </BlurTarget.Provider>
  );
}
