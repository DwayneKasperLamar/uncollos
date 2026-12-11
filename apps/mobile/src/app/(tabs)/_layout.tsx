import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { FloatingNav } from '@/components/FloatingNav';

// The phone's own tab bar is hidden; FloatingNav draws the floating one over the screens.
export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: 'none' }, sceneStyle: { backgroundColor: 'transparent' } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="art" />
        <Tabs.Screen name="furniture" />
        <Tabs.Screen name="saved" />
        <Tabs.Screen name="you" />
        <Tabs.Screen name="search" />
      </Tabs>
      <FloatingNav />
    </View>
  );
}
