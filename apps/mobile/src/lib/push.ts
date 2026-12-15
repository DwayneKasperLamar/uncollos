// Phone alerts: tells the server how to reach this phone. It asks for nothing and shows nothing; if the person said no, or the
// app was built without its Firebase file, it quietly does nothing and the server simply has no phone to alert.
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { BASE_URL, staffCall } from './http';

let kept: string | null = null;

export async function registerPhone() {
  if (!BASE_URL || Platform.OS === 'web') return;
  try {
    // An alert that arrives while the app is open is shown too.
    Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await staffCall('POST', '/v1/me/push-token', { token: data, platform: Platform.OS });
    kept = data;
  } catch {
    // no Firebase file in this build, or offline: the next start tries again
  }
}

/** Signing out: this phone should stop getting the last person's alerts. */
export async function forgetPhone() {
  if (!kept) return;
  const token = kept;
  kept = null;
  await staffCall('POST', '/v1/me/push-token/forget', { token, platform: Platform.OS }).catch(() => {});
}

/** Tapping an alert that carries a screen of ours (data.url, starting with "/") opens it, whether the app was open or closed. */
export function useAlertTaps(on: boolean) {
  useEffect(() => {
    if (!on || Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse) => {
      const url = response.notification.request.content.data?.url;
      if (typeof url !== 'string' || !url.startsWith('/')) return;
      Notifications.clearLastNotificationResponse();
      router.push(url as Href);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const listening = Notifications.addNotificationResponseReceivedListener(open);
    return () => listening.remove();
  }, [on]);
}
