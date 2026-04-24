import Constants from "expo-constants";
import { Platform } from "react-native";

import { getNotificationsModule } from "./getNotificationsModule";
import type {
  Notification,
  NotificationBehavior,
  PushPermissionStatus,
  PushProviderMode,
} from "../types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExpoConstants = typeof Constants & Record<string, any>;

/**
 * Default foreground notification behavior. Consumers can override via `customNotificationHandler`.
 */
export const DEFAULT_NOTIFICATION_BEHAVIOR: NotificationBehavior = {
  shouldShowAlert: true,
  shouldPlaySound: true,
  shouldSetBadge: true,
  shouldShowBanner: true,
  shouldShowList: true,
};

/**
 * Resolve the Expo project ID. Returns null if nothing is configured —
 * callers should surface a helpful error when this happens because
 * `getExpoPushTokenAsync` needs the project ID.
 */
export function getProjectId(): string | null {
  const constants = Constants as ExpoConstants;

  if (constants.expoConfig?.extra?.eas?.projectId) {
    return constants.expoConfig.extra.eas.projectId;
  }
  if (constants.easConfig?.projectId) {
    return constants.easConfig.projectId;
  }
  return null;
}

export async function requestPushPermission(): Promise<PushPermissionStatus> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return "unavailable";

  const { status: existing } = await NotificationsModule.getPermissionsAsync();
  if (existing === "granted") return "granted";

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
      "[SuprSend] Expo projectId is not configured. Ensure your " +
        "app.json / app.config.js has extra.eas.projectId set, or that " +
        "you have run `eas init`.",
    );
    return null;
  }

  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return null;

  try {
    const token = await NotificationsModule.getExpoPushTokenAsync({
      projectId,
    });
    return token?.data ?? null;
  } catch (err) {
    console.error("[SuprSend] Error getting Expo push token:", err);
    return null;
  }
}

export async function getNativeDevicePushToken(): Promise<{
  provider: "apns" | "fcm";
  token: string;
} | null> {
  console.log("[SuprSend] Getting native device push token...");
  const NotificationsModule = getNotificationsModule();
  console.log("[SuprSend] NotificationsModule", NotificationsModule);
  if (!NotificationsModule) return null;
  console.log("[SuprSend] NotificationsModule after it");
  try {
    const { type, data } = await NotificationsModule.getDevicePushTokenAsync();
    console.log(`[SuprSend] Got native push token (type: ${type}).`, data);
    const provider = type === "ios" ? "apns" : "fcm";
    return { provider, token: data };
  } catch (err) {
    console.log("[SuprSend] Error getting native device push token:", err);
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

  await NotificationsModule.setNotificationChannelAsync("default", {
    name: "Default",
    importance: NotificationsModule.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#FF231F7C",
  });
}

export function isPushNotificationSupported(): boolean {
  return true;
}

export function isAndroid(): boolean {
  return Platform.OS === "android";
}

export function isIOS(): boolean {
  return Platform.OS === "ios";
}

export async function registerForPushNotifications(options: {
  mode: PushProviderMode;
  setupAndroidChannel?: () => Promise<void>;
}): Promise<
  | { mode: "expo"; token: string }
  | { mode: "native"; provider: "apns" | "fcm"; token: string }
  | null
> {
  const { mode, setupAndroidChannel = setupDefaultAndroidChannel } = options;

  // Android needs a channel to exist before the system will show the
  // permission prompt on Android 13+, so do this first.
  if (isAndroid()) {
    await setupAndroidChannel();
  }

  const permission = await requestPushPermission();
  if (permission === "unavailable") return null;
  if (permission !== "granted") {
    console.warn(
      `[SuprSend] Push permission not granted (status: ${permission}).`,
    );
    return null;
  }

  if (mode === "expo") {
    const token = await getExpoPushToken();
    return token ? { mode: "expo", token } : null;
  }

  const native = await getNativeDevicePushToken();
  return native
    ? { mode: "native", provider: native.provider, token: native.token }
    : null;
}

export function getSuprSendNotificationId(
  notification: Notification,
): string | undefined {
  const data = notification.request.content.data;
  if (!data) return undefined;

  return (data["n_id"] as string) ?? (data["id"] as string) ?? undefined;
}

export function isSuprSendNotification(notification: Notification): boolean {
  const data = notification.request.content.data;
  if (!data) return false;

  return Boolean(data["n_id"] ?? data["ss_request_id"] ?? data["$ss"]);
}
