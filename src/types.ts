import type { ReactNode } from 'react';

// ---------------------------------------------------------------------------
// Notification shapes — mirror the subset of `expo-notifications` we call.
// Consumers get the full types via `expo-notifications` itself where relevant.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Push permission / provider modes
// ---------------------------------------------------------------------------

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

export type PushKind = 'native' | 'expo';

// ---------------------------------------------------------------------------
// Push provider props
// ---------------------------------------------------------------------------

export interface BasePushProviderProps {
  children: ReactNode;

  /**
   * Automatically request permission and register the token when the
   * user becomes authenticated. Defaults to true. Disable if you want
   * a two-step onboarding where the user opts in later.
   */
  autoRegister?: boolean;

  /**
   * Override the default foreground notification behavior. Return a
   * `NotificationBehavior` (or a promise of one) describing what the OS
   * should do when a push arrives while the app is open.
   */
  customNotificationHandler?: (
    notification: Notification
  ) => Promise<NotificationBehavior> | NotificationBehavior;

  /**
   * Custom Android channel setup. Called before the permission request
   * — Android 13+ requires channel metadata to exist for the prompt to
   * show an accurate importance level.
   */
  setupAndroidNotificationChannel?: () => Promise<void>;
}

/**
 * Props for the native (FCM on Android, APNs on iOS) push provider.
 * This is the recommended setup for production — tokens flow directly
 * to SuprSend, matching the native Android/iOS SDK behavior.
 */
export type SuprSendNativePushProviderProps = BasePushProviderProps;

/**
 * Props for the Expo push provider. Use this only if your SuprSend
 * workspace is configured with the matching Expo push vendor.
 */
export type SuprSendExpoPushProviderProps = BasePushProviderProps;

export interface SuprSendPushProviderCoreProps extends BasePushProviderProps {
  kind: PushKind;
}

// ---------------------------------------------------------------------------
// Push hook surface
// ---------------------------------------------------------------------------

/**
 * Returned from `useSuprSendPushNotifications()`.
 */
export interface SuprSendPushNotifications {
  /**
   * Run permission → token → SuprSend channel append. Resolves with the
   * token, or null on failure / permission denial. Safe to call multiple
   * times — idempotent on the server.
   */
  registerPushNotification: () => Promise<string | null>;

  /**
   * Remove the current token from the user's SuprSend channels. Call on
   * logout. Does not revoke the OS-level push permission.
   */
  unregisterPushNotification: () => Promise<void>;

  /**
   * Subscribe to foreground push notifications. Returns an unsubscribe
   * function — drop directly into `useEffect`.
   */
  onPushNotificationReceived: (
    handler: (notification: Notification) => void
  ) => () => void;

  /**
   * Subscribe to notification taps. Returns an unsubscribe function —
   * drop directly into `useEffect`.
   */
  onPushNotificationTapped: (
    handler: (response: NotificationResponse) => void
  ) => () => void;
}

export interface SuprSendPushContextValue {
  register: () => Promise<string | null>;
  unregister: () => Promise<void>;
  subscribeReceived: (fn: (n: Notification) => void) => () => void;
  subscribeTapped: (fn: (r: NotificationResponse) => void) => () => void;
}

// ---------------------------------------------------------------------------
// registerToken
// ---------------------------------------------------------------------------

export interface RegisterTokenInput {
  mode: PushProviderMode;
  /** For native mode: 'apns' | 'fcm'. Ignored for Expo mode. */
  provider?: 'apns' | 'fcm';
  token: string;
  deviceId: string;
}

/**
 * Minimal shape returned by `registerTokenWithSuprSend`. Intentionally
 * redeclared here (rather than imported from web-sdk) so this package
 * stays decoupled from web-sdk internal enums and version drift.
 */
export interface PushEventApiResponse {
  status: 'success' | 'error';
  body?: unknown;
  statusCode?: number;
  error?: { type?: string; message?: string };
}
