import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, WorkSans_500Medium, WorkSans_600SemiBold, WorkSans_700Bold, WorkSans_800ExtraBold, WorkSans_900Black } from '@expo-google-fonts/work-sans';
import { registerPhone } from '@/lib/push';
import { StoreProvider, useStore } from '@/lib/store';
import { ThemeProvider, useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Routes() {
  const { signedIn, ready } = useStore();
  const { c, dark } = useTheme();
  // Wait until the saved sign-in is read, or a signed-in person would flash the welcome screen first.
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  useEffect(() => { if (signedIn) void registerPhone(); }, [signedIn]);
  if (!ready) return null;
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="signed-in" />
        {/* a scanned sticker opens whether or not anyone is signed in */}
        <Stack.Screen name="c/[code]" />
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="artwork/[id]" />
          <Stack.Screen name="view3d/[id]" />
          <Stack.Screen name="example/[id]" />
          <Stack.Screen name="event/[id]" />
          <Stack.Screen name="appearance" />
          <Stack.Screen name="notification-settings" />
          <Stack.Screen name="cart" />
          <Stack.Screen name="pay" />
          <Stack.Screen name="paid" />
          <Stack.Screen name="orders" />
          <Stack.Screen name="order/[id]" />
          <Stack.Screen name="address" />
          <Stack.Screen name="inbox" />
          <Stack.Screen name="my-tickets" />
          <Stack.Screen name="delete-account" />
          <Stack.Screen name="events" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="furniture/[id]" />
          <Stack.Screen name="atelier" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ WorkSans_500Medium, WorkSans_600SemiBold, WorkSans_700Bold, WorkSans_800ExtraBold, WorkSans_900Black });
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <StoreProvider>
            <Routes />
          </StoreProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
