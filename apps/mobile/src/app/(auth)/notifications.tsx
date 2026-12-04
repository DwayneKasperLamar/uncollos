import { useState } from 'react';
import { Platform, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Note, Text } from '@/components/ui';
import { useStore } from '@/lib/store';
import { useTheme } from '@/lib/theme';

const REASONS = ['New art in categories you follow', 'Your frame is made and shipped', 'Silkroad is at your door'];

export default function TurnOnNotifications() {
  const { signIn, markNotificationsAsked } = useStore();
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);

  async function turnOn() {
    setBusy(true);
    try {
      // Android 13 and newer only shows the question once a channel exists.
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Uncollos', importance: AndroidImportance.DEFAULT });
      const existing = await Notifications.getPermissionsAsync();
      if (!existing.granted && existing.canAskAgain) await Notifications.requestPermissionsAsync();
    } catch {
      // No notifications on this device (for example in a web preview). Not an error the buyer needs to see.
    }
    markNotificationsAsked();
    signIn();
  }
  function notNow() { markNotificationsAsked(); signIn(); }

  return (
    <Screen>
      <View style={{ flex: 1, padding: 20 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={50} />
          </View>
          <View style={{ gap: 6, alignItems: 'center' }}>
            <Text weight={900} size={26} accessibilityRole="header">Stay in the loop</Text>
            <Text color="muted" size={13} weight={500} align="center">We will only tell you things you asked for.</Text>
          </View>
          <View style={{ alignSelf: 'stretch', backgroundColor: c.card, borderRadius: 18, overflow: 'hidden' }}>
            {REASONS.map((r, i) => (
              <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                <Icon name="check" size={16} />
                <Text weight={700} size={13}>{r}</Text>
              </View>
            ))}
          </View>
          <Button label="Turn on notifications" onPress={turnOn} disabled={busy} style={{ alignSelf: 'stretch' }} />
          <Button label="Not now" variant="soft" height={42} onPress={notNow} style={{ alignSelf: 'stretch' }} />
          <Note>The phone then asks its own yes or no. If you say no, nothing breaks, and the You screen will have a switch to turn it on later.</Note>
        </View>
      </View>
    </Screen>
  );
}
