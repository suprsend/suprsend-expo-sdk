import type { ReactNode } from "react";
import type { LocationPayload as CoreLocationPayload } from "@suprsend/react-core";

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
  getLastNotificationResponseAsync: () => Promise<NotificationResponse | null>;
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

export interface SuprSendPushProviderProps {
  children: ReactNode;
  autoRegister?: boolean;
  customNotificationHandler?: CustomNotificationHandler;
  setupAndroidNotificationChannel?: () => Promise<void>;
}

export interface SuprSendPushNotifications {
  registerPushNotification: () => Promise<string | null>;
  unregisterPushNotification: () => Promise<void>;
  onPushNotificationReceived: (
    handler: NotificationReceivedHandler,
  ) => () => void;
  onPushNotificationTapped: (handler: NotificationTappedHandler) => () => void;
}

export interface RegisterTokenInput {
  provider: NativeTokenProvider;
  token: string;
  deviceId: string;
}

export interface IosPushChannelPayload {
  $iospush: string;
  $id_provider: "apns";
  $device_id: string;
  $bundle_id?: string;
}

export interface AndroidPushChannelPayload {
  $androidpush: string;
  $id_provider: "fcm";
  $device_id: string;
}

export type PushChannelPayload =
  | IosPushChannelPayload
  | AndroidPushChannelPayload;

// Redeclared locally to keep this package decoupled from web-sdk internals.
export interface SuprSendApiResponse {
  status: "success" | "error";
  body?: unknown;
  statusCode?: number;
  error?: { type?: string; message?: string };
}

/** @deprecated Use `SuprSendApiResponse`. */
export type PushEventApiResponse = SuprSendApiResponse;

export interface LocationPayload extends CoreLocationPayload {
  // Location precision the user granted, as reported by the OS, e.g.
  // "fine" / "coarse" (Android) or "fullAccuracy" / "reducedAccuracy" (iOS).
  // Sent as passed.
  precision?: string;
}

export interface SuprSendLocation {
  setLocation: (location: LocationPayload) => Promise<SuprSendApiResponse>;
}

export interface CachedToken {
  distinctId: string;
  token: string;
  deviceId: string;
  // Absent on entries cached before tenant scoping; treated as no tenant.
  tenantId?: string | null;
  // Absent on older entries; derived from the platform when missing.
  provider?: NativeTokenProvider;
}

export interface SuprSendPushContextValue {
  register: (options?: { force?: boolean }) => Promise<string | null>;
  unregister: () => Promise<void>;
  subscribeReceived: (fn: NotificationReceivedHandler) => () => void;
  subscribeTapped: (fn: NotificationTappedHandler) => () => void;
}
