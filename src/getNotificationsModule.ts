/**
 * Lazy, failure-tolerant loader for `expo-notifications`.
 *
 * Starting with Expo SDK 53, Android push support was removed from Expo Go.
 * Requiring the module eagerly throws in that environment and crashes the
 * JS bundle at parse time. We require it lazily so consumers still get a
 * usable library (feed continues to work) with a clear console warning
 * instead of a hard crash.
 */

// These shapes are intentionally loose — we mirror the subset of
// expo-notifications we actually call. Consumers get the full type via
// the re-exports from `expo-notifications` itself where relevant.

export interface NotificationRequest {
  content: {
    title?: string | null;
    body?: string | null;
    data?: Record<string, unknown>;
    subtitle?: string | null;
    sound?: string | null;
    badge?: number | null;
    // iOS attachments, Android large image
    attachments?: Array<{
      identifier?: string;
      url?: string;
      type?: string;
    }>;
  };
  trigger?: unknown;
  identifier: string;
}

export interface Notification {
  date: number;
  request: NotificationRequest;
}

export interface NotificationResponse {
  notification: Notification;
  actionIdentifier: string;
  userText?: string;
}

export interface NotificationBehavior {
  shouldShowAlert?: boolean;
  shouldPlaySound?: boolean;
  shouldSetBadge?: boolean;
  shouldShowBanner?: boolean;
  shouldShowList?: boolean;
}

export interface ExpoNotificationsModule {
  setNotificationHandler: (handler: {
    handleNotification: (
      notification: Notification
    ) => Promise<NotificationBehavior>;
  }) => void;
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getExpoPushTokenAsync: (options: {
    projectId: string;
  }) => Promise<{ data: string }>;
  getDevicePushTokenAsync: () => Promise<{ type: string; data: string }>;
  addNotificationReceivedListener: (
    listener: (notification: Notification) => void
  ) => { remove: () => void };
  addNotificationResponseReceivedListener: (
    listener: (response: NotificationResponse) => void
  ) => { remove: () => void };
  setNotificationChannelAsync: (
    channelId: string,
    channel: Record<string, unknown>
  ) => Promise<unknown>;
  setBadgeCountAsync: (count: number) => Promise<boolean>;
  getBadgeCountAsync: () => Promise<number>;
  dismissAllNotificationsAsync: () => Promise<void>;
  AndroidImportance: {
    MIN: number;
    LOW: number;
    DEFAULT: number;
    HIGH: number;
    MAX: number;
  };
}

let cached: ExpoNotificationsModule | null | undefined = undefined;
let warned = false;

export function getNotificationsModule(): ExpoNotificationsModule | null {
  if (cached !== undefined) return cached;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as ExpoNotificationsModule;
    cached = mod;
    return cached;
  } catch (err) {
    cached = null;
    if (!warned) {
      warned = true;
      console.warn(
        '[SuprSend] expo-notifications could not be loaded. Push ' +
          'notifications will be disabled. This is expected on Android ' +
          'Expo Go (SDK 53+). Use a development build to enable push.',
        err
      );
    }
    return null;
  }
}
