import type { ReactNode } from "react";

export interface NotificationRequest {
  content: {
    title?: string | null;
    body?: string | null;
    data?: Record<string, unknown>;
    subtitle?: string | null;
    sound?: string | null;
    badge?: number | null;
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

export type NotificationReceivedHandler = (notification: Notification) => void;

export type NotificationTappedHandler = (
  response: NotificationResponse,
) => void;

export type CustomNotificationHandler = (
  notification: Notification,
) => Promise<NotificationBehavior> | NotificationBehavior;

export interface ExpoNotificationsModule {
  setNotificationHandler: (handler: {
    handleNotification: (
      notification: Notification,
    ) => Promise<NotificationBehavior>;
  }) => void;
  getPermissionsAsync: () => Promise<{ status: string }>;
  requestPermissionsAsync: () => Promise<{ status: string }>;
  getDevicePushTokenAsync: () => Promise<{ type: string; data: string }>;
  addNotificationReceivedListener: (listener: NotificationReceivedHandler) => {
    remove: () => void;
  };
  addNotificationResponseReceivedListener: (
    listener: NotificationTappedHandler,
  ) => { remove: () => void };
  setNotificationChannelAsync: (
    channelId: string,
    channel: Record<string, unknown>,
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

export type PushPermissionStatus =
  | "granted"
  | "denied"
  | "undetermined"
  | "unavailable";

export type NativeTokenProvider = "apns" | "fcm";

export interface NativePushToken {
  provider: NativeTokenProvider;
  token: string;
}

export interface RegisterForPushNotificationsOptions {
  setupAndroidChannel?: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Push provider props
// ---------------------------------------------------------------------------

/**
 * Props for the native (FCM on Android, APNs on iOS) push provider.
 * Tokens flow directly to SuprSend, matching the native Android/iOS SDK
 * behavior.
 */
export interface SuprSendPushProviderProps {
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
  customNotificationHandler?: CustomNotificationHandler;

  /**
   * Custom Android channel setup. Called before the permission request
   * — Android 13+ requires channel metadata to exist for the prompt to
   * show an accurate importance level.
   */
  setupAndroidNotificationChannel?: () => Promise<void>;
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
    handler: NotificationReceivedHandler,
  ) => () => void;

  /**
   * Subscribe to notification taps. Returns an unsubscribe function —
   * drop directly into `useEffect`.
   */
  onPushNotificationTapped: (handler: NotificationTappedHandler) => () => void;
}

// ---------------------------------------------------------------------------
// SuprSend event payloads
// ---------------------------------------------------------------------------

export interface RegisterTokenInput {
  provider: NativeTokenProvider;
  token: string;
  deviceId: string;
}

export interface IosPushChannelPayload {
  $iospush: string;
  $id_provider: "apns";
  $device_id: string;
}

export interface AndroidPushChannelPayload {
  $androidpush: string;
  $id_provider: "fcm";
  $device_id: string;
}

export type PushChannelPayload =
  | IosPushChannelPayload
  | AndroidPushChannelPayload;

/**
 * Minimal shape returned by `registerTokenWithSuprSend`. Intentionally
 * redeclared here (rather than imported from web-sdk) so this package
 * stays decoupled from web-sdk internal enums and version drift.
 */
export interface PushEventApiResponse {
  status: "success" | "error";
  body?: unknown;
  statusCode?: number;
  error?: { type?: string; message?: string };
}

// ---------------------------------------------------------------------------
// Internal storage
// ---------------------------------------------------------------------------

export interface CachedToken {
  token: string;
  provider: NativeTokenProvider;
  deviceId: string;
}

// ---------------------------------------------------------------------------
// Internal context
// ---------------------------------------------------------------------------

export interface SuprSendPushContextValue {
  register: (options?: { force?: boolean }) => Promise<string | null>;
  unregister: () => Promise<void>;
  subscribeReceived: (fn: NotificationReceivedHandler) => () => void;
  subscribeTapped: (fn: NotificationTappedHandler) => () => void;
}
