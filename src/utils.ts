import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import {
  type NotificationBehavior,
  type Notification,
  getNotificationsModule,
} from './getNotificationsModule';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExpoConstants = typeof Constants & Record<string, any>;

/**
 * Permission status values returned by expo-notifications.
 * "unavailable" means the native module couldn't be loaded (e.g. Android
 * Expo Go from SDK 53 onward).
 */
export type PushPermissionStatus =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unavailable';

/**
 * Which kind of token to register with SuprSend.
 * - `expo`: Expo push token, sent via Expo's push service.
 * - `native`: Native FCM (Android) / APNs (iOS) token, sent directly by
 *   SuprSend to the vendor. Recommended for production — it's what
 *   SuprSend's native Android/iOS SDKs use.
 */
export type PushProviderMode = 'expo' | 'native';

/**
 * Default foreground notification behavior — show the alert, play sound,
 * set the badge, and surface in the notification list. Consumers can
 * override via `customNotificationHandler`.
 */
export const DEFAULT_NOTIFICATION_BEHAVIOR: NotificationBehavior = {
  shouldShowAlert: true,
  shouldPlaySound: true,
  shouldSetBadge: true,
  shouldShowBanner: true,
  shouldShowList: true,
};

/**
 * Resolve the Expo project ID across SDK versions. Returns null if nothing
 * is configured — callers should surface a helpful error when this happens
 * because `getExpoPushTokenAsync` needs the project ID.
 */
export function getProjectId(): string | null {
  const constants = Constants as ExpoConstants;

  // EAS builds (SDK 48+)
  if (constants.expoConfig?.extra?.eas?.projectId) {
    return constants.expoConfig.extra.eas.projectId;
  }
  // Newer easConfig path
  if (constants.easConfig?.projectId) {
    return constants.easConfig.projectId;
  }
  // Older SDKs
  if (constants.manifest?.extra?.eas?.projectId) {
    return constants.manifest.extra.eas.projectId;
  }
  if (constants.manifest2?.extra?.eas?.projectId) {
    return constants.manifest2.extra.eas.projectId;
  }
  return null;
}

export async function requestPushPermission(): Promise<PushPermissionStatus> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return 'unavailable';

  const { status: existing } = await NotificationsModule.getPermissionsAsync();
  if (existing === 'granted') return 'granted';

  const { status } = await NotificationsModule.requestPermissionsAsync();
  return status as PushPermissionStatus;
}

/**
 * Get an Expo push token (used via Expo's push service).
 */
export async function getExpoPushToken(): Promise<string | null> {
  const projectId = getProjectId();
  if (!projectId) {
    console.error(
      '[SuprSend] Expo projectId is not configured. Ensure your ' +
        'app.json / app.config.js has extra.eas.projectId set, or that ' +
        'you have run `eas init`.'
    );
    return null;
  }

  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return null;

  try {
    const token = await NotificationsModule.getExpoPushTokenAsync({ projectId });
    return token?.data ?? null;
  } catch (err) {
    console.error('[SuprSend] Error getting Expo push token:', err);
    return null;
  }
}

/**
 * Get the native device token. Returns `{ type: 'apns' | 'fcm', data: string }`
 * or null. This is what SuprSend's native SDKs register — it maps directly
 * to the `$iospush` / `$androidpush` channels on the server.
 */
export async function getNativeDevicePushToken(): Promise<{
  provider: 'apns' | 'fcm';
  token: string;
} | null> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return null;

  try {
    const { type, data } = await NotificationsModule.getDevicePushTokenAsync();
    // expo-notifications returns type 'ios' or 'android' — normalize.
    const provider = type === 'ios' ? 'apns' : 'fcm';
    return { provider, token: data };
  } catch (err) {
    console.error('[SuprSend] Error getting native device push token:', err);
    return null;
  }
}

/**
 * Default Android channel. Android 8+ requires a channel to exist before
 * notifications can be shown, and Android 13+ uses channel importance
 * alongside the POST_NOTIFICATIONS permission prompt.
 */
export async function setupDefaultAndroidChannel(): Promise<void> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return;

  await NotificationsModule.setNotificationChannelAsync('default', {
    name: 'Default',
    importance: NotificationsModule.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FF231F7C',
  });
}

export function isPushNotificationSupported(): boolean {
  return Device.isDevice;
}

export function isAndroid(): boolean {
  return Platform.OS === 'android';
}

export function isIOS(): boolean {
  return Platform.OS === 'ios';
}

/**
 * Full registration flow: permission → Android channel → token.
 * Returns either an Expo token or a native provider-specific token
 * depending on `mode`.
 */
export async function registerForPushNotifications(options: {
  mode: PushProviderMode;
  setupAndroidChannel?: () => Promise<void>;
}): Promise<
  | { mode: 'expo'; token: string }
  | { mode: 'native'; provider: 'apns' | 'fcm'; token: string }
  | null
> {
  const { mode, setupAndroidChannel = setupDefaultAndroidChannel } = options;

  if (!isPushNotificationSupported()) {
    console.warn(
      '[SuprSend] Push notifications require a physical device. ' +
        'Simulators/emulators will not receive push.'
    );
    return null;
  }

  // Android needs a channel to exist before the system will show the
  // permission prompt on Android 13+, so do this first.
  if (isAndroid()) {
    await setupAndroidChannel();
  }

  const permission = await requestPushPermission();
  if (permission === 'unavailable') return null;
  if (permission !== 'granted') {
    console.warn(
      `[SuprSend] Push permission not granted (status: ${permission}).`
    );
    return null;
  }

  if (mode === 'expo') {
    const token = await getExpoPushToken();
    return token ? { mode: 'expo', token } : null;
  }

  const native = await getNativeDevicePushToken();
  return native
    ? { mode: 'native', provider: native.provider, token: native.token }
    : null;
}

/**
 * Extract SuprSend's notification id from an incoming push payload.
 * SuprSend sends it under `n_id` in the data payload — see the inbox
 * feed notification interface.
 */
export function getSuprSendNotificationId(
  notification: Notification
): string | undefined {
  const data = notification.request.content.data;
  if (!data) return undefined;
  // SuprSend uses `n_id` for inbox notifications and `id` on some push payloads
  return (data['n_id'] as string) ?? (data['id'] as string) ?? undefined;
}

/**
 * True when a push came from SuprSend. Useful for guarding engagement
 * updates so third-party push notifications aren't mis-attributed.
 */
export function isSuprSendNotification(notification: Notification): boolean {
  const data = notification.request.content.data;
  if (!data) return false;
  // Presence of either a SuprSend notification id or a SuprSend request id
  return Boolean(data['n_id'] ?? data['ss_request_id'] ?? data['$ss']);
}
