import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Epilogue_500Medium, Epilogue_600SemiBold, Epilogue_700Bold, Epilogue_800ExtraBold, Epilogue_900Black } from '@expo-google-fonts/epilogue';
import { TermsGate } from '@/components/TermsGate';
import { registerPhone, useAlertTaps } from '@/lib/push';
import { StoreProvider, useStore } from '@/lib/store';
import { TERMS_VERSION, acceptedVersion, keepAcceptance, tellServer } from '@/lib/terms';
import { ThemeProvider, useTheme } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Routes() {
  const { signedIn, ready } = useStore();
  const { c, dark } = useTheme();
  // Nobody uses the app before accepting the Terms. The acceptance is kept on the phone, so this works before sign-in,
  // and is told to the server (which keeps who accepted which version and when) as soon as someone is signed in.
  const [accepted, setAccepted] = useState<number | null>(null);
  useEffect(() => { void acceptedVersion().then(setAccepted); }, []);
  useEffect(() => { if (signedIn && accepted && accepted >= TERMS_VERSION) void tellServer(accepted).catch(() => {}); }, [signedIn, accepted]);
  // Wait until the saved sign-in is read, or a signed-in person would flash the welcome screen first.
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  useEffect(() => { if (signedIn) void registerPhone(); }, [signedIn]);
  useAlertTaps(ready && signedIn);
  if (!ready || accepted === null) return null;
  if (accepted < TERMS_VERSION) return <TermsGate onAccept={() => { void keepAcceptance(TERMS_VERSION); setAccepted(TERMS_VERSION); }} />;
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
          <Stack.Screen name="my-memes" />
          <Stack.Screen name="meme/[id]" />
          <Stack.Screen name="meme-pack/[id]" />
          <Stack.Screen name="delete-account" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="furniture/[id]" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="chats" />
          <Stack.Screen name="atelier" />
          <Stack.Screen name="artist/[id]" />
          <Stack.Screen name="claim/[id]" />
          <Stack.Screen name="report/[id]" />
          <Stack.Screen name="claims" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Epilogue_500Medium, Epilogue_600SemiBold, Epilogue_700Bold, Epilogue_800ExtraBold, Epilogue_900Black });
  // A font that fails to load must not leave a blank screen: carry on with the phone's own font.
  if (!fontsLoaded && !fontError) return null;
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
