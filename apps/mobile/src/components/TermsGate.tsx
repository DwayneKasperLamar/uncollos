// The screen nobody gets past without accepting the Terms of Use and Sale and the Privacy notice (drawing 2026-12-16, section 8).
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons';
import { Button, Text, tap } from '@/components/ui';
import { PRIVACY_URL, TERMS_URL } from '@/lib/terms';
import { useTheme } from '@/lib/theme';

function LinkRow({ label, url }: { label: string; url: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${label}. Opens in your browser`} onPress={() => { tap(); WebBrowser.openBrowserAsync(url).catch(() => {}); }}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Text weight={700} size={13}>{label}</Text>
      <Icon name="next" size={16} color="muted" />
    </Pressable>
  );
}

export function TermsGate({ onAccept }: { onAccept: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [ticked, setTicked] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 16) }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text weight={900} size={16} color="artInk">shh</Text>
        </View>
        <Text weight={900} size={26} align="center" accessibilityRole="header">Before you continue</Text>
        <Text color="muted" size={13} weight={500} align="center" style={{ maxWidth: 300 }}>Please read our Terms of Use and Sale and our Privacy notice. You must accept them to use Uncollos.</Text>
        <View style={{ alignSelf: 'stretch', backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' }}>
          <LinkRow label="Terms of Use and Sale" url={TERMS_URL} />
          <LinkRow label="Privacy notice" url={PRIVACY_URL} />
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} accessibilityLabel="I am 18 or older, I have read the Terms of Use and Sale and the Privacy notice, and I accept them"
          onPress={() => { tap(); setTicked((t) => !t); }} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', alignSelf: 'stretch' }}>
          <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: ticked ? c.accent : c.muted, backgroundColor: ticked ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
            {ticked ? <Icon name="check" size={14} color="artInk" /> : null}
          </View>
          <Text size={13} weight={600} style={{ flex: 1 }}>I am 18 or older, I have read the Terms of Use and Sale and the Privacy notice, and I accept them.</Text>
        </Pressable>
      </ScrollView>
      <View style={{ paddingHorizontal: 24, gap: 10 }}>
        <Button label="Accept and continue" disabled={!ticked} onPress={onAccept} />
        <Text color="muted" size={11} weight={500} align="center">Uncollos cannot be used without accepting.</Text>
      </View>
    </View>
  );
}
