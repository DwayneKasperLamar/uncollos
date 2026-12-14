import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, ScrollView, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Icon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SubHeader } from '@/components/Settings';
import { Button, Note, Text } from '@/components/ui';
import { useTheme } from '@/lib/theme';

type Perm = { state: 'checking' | 'on' | 'off' | 'unavailable'; canAsk: boolean };

// What the phone itself says about this app's notifications, not a switch of our own.
function readPermission(): Promise<Perm> {
  return Notifications.getPermissionsAsync()
    .then((p): Perm => ({ state: p.granted ? 'on' : 'off', canAsk: p.canAskAgain }))
    .catch((): Perm => ({ state: 'unavailable', canAsk: false }));
}

export default function NotificationSettings() {
  const { c } = useTheme();
  const [perm, setPerm] = useState<Perm>({ state: 'checking', canAsk: false });
  const refresh = useCallback(() => { readPermission().then(setPerm); }, []);

  useEffect(() => {
    refresh();
    // Coming back from the phone's own settings: read the answer again.
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  async function turnOn() {
    try {
      // Android 13 and newer only shows the question once a channel exists.
      if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Uncollos', importance: AndroidImportance.DEFAULT });
      await Notifications.requestPermissionsAsync();
    } catch {
      // Nothing to ask here (a web preview, for example); the screen reads the state again below.
    }
    refresh();
  }

  const on = perm.state === 'on';
  return (
    <Screen>
      <SubHeader title="Notifications" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={{ backgroundColor: c.card, borderRadius: 18, padding: 18, gap: 12, alignItems: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: on ? c.accent : c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="bell" size={28} color={on ? 'bg' : 'ink'} />
          </View>
          <Text weight={800} size={16} align="center">
            {perm.state === 'checking' ? 'Checking…' : on ? 'Notifications are on' : perm.state === 'off' ? 'Notifications are off' : 'Not available here'}
          </Text>
          <Text color="muted" size={12} weight={500} align="center">
            {perm.state === 'unavailable'
              ? 'This device cannot show notifications (a web preview, for example). On your phone this screen shows your phone’s setting.'
              : on
                ? 'To turn them off, use your phone’s settings.'
                : 'Turn them on to hear when your frame is made and when it is on its way.'}
          </Text>
          {perm.state === 'off' && perm.canAsk ? <Button label="Turn on notifications" onPress={turnOn} style={{ alignSelf: 'stretch' }} /> : null}
          {(perm.state === 'off' && !perm.canAsk) || on ? (
            <Button label="Open phone settings" variant="soft" height={44} onPress={() => { Linking.openSettings().catch(() => {}); }} style={{ alignSelf: 'stretch' }} />
          ) : null}
        </View>
        <Note>News about your orders shows under the bell. Alerts on your phone start with a later version of the app; this keeps your permission ready for them.</Note>
      </ScrollView>
    </Screen>
  );
}
