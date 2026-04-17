import type { ReactNode } from 'react';

import type {
  Notification,
  NotificationBehavior,
  NotificationResponse,
} from './getNotificationsModule';

interface BasePushProviderProps {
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

  /**
   * When true (default), foreground pushes and taps are auto-tracked
   * as SuprSend engagement events. Turn off if you handle engagement
   * yourself.
   */
  trackEngagement?: boolean;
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

/**
 * The lifecycle stage of push registration.
 * - `idle`: no registration attempt has run (or it was reset).
 * - `registering`: permission / token / SuprSend append is in flight.
 * - `registered`: token is live on the user's SuprSend channels.
 * - `error`: registration failed; see `SuprSendPushStatus.error`.
 */
export type PushRegistrationStatus =
  | 'idle'
  | 'registering'
  | 'registered'
  | 'error';

/**
 * Read-only snapshot of the current push registration state. Returned
 * from `useSuprSendPushStatus()`.
 */
export interface SuprSendPushStatus {
  token: string | null;
  tokenProvider: 'apns' | 'fcm' | 'expo' | null;
  deviceId: string | null;
  status: PushRegistrationStatus;
  error: Error | null;
}

/**
 * Imperative push actions. Returned from `useSuprSendPushActions()`.
 */
export interface SuprSendPushActions {
  /**
   * Run permission → token → SuprSend channel append. Resolves with the
   * token, or null on failure / permission denial. Safe to call multiple
   * times — idempotent on the server.
   */
  register: () => Promise<string | null>;

  /**
   * Remove the current token from the user's SuprSend channels. Call on
   * logout. Does not revoke the OS-level push permission.
   */
  unregister: () => Promise<void>;
}

/**
 * Options for `useSuprSendNotification()`. Pass either or both
 * handlers; they're scoped to the calling component's lifecycle.
 */
export interface UseSuprSendNotificationOptions {
  /** Foreground push arrived while the app is open. */
  onReceived?: (notification: Notification) => void;
  /** User opened (tapped) a notification. */
  onTapped?: (response: NotificationResponse) => void;
}
