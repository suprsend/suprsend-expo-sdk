import { Platform } from "react-native";

import type {
  NativePushToken,
  Notification,
  NotificationBehavior,
  PushPermissionStatus,
  RegisterForPushNotificationsOptions,
} from "../types";
import { getNotificationsModule } from "./getNotificationsModule";

export * from "./clientUserAgent";
export * from "./getNotificationsModule";
export * from "./storage";
export * from "./ssEvents";

export function uuidv4(): string {
  const bytes = new Uint8Array(16);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globalCrypto: any = (globalThis as any).crypto;
  if (globalCrypto?.getRandomValues) {
    globalCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return (
    hex.slice(0, 4).join("") +
    "-" +
    hex.slice(4, 6).join("") +
    "-" +
    hex.slice(6, 8).join("") +
    "-" +
    hex.slice(8, 10).join("") +
    "-" +
    hex.slice(10, 16).join("")
  );
}

export const DEFAULT_NOTIFICATION_BEHAVIOR: NotificationBehavior = {
  shouldShowAlert: true,
  shouldPlaySound: true,
  shouldSetBadge: true,
  shouldShowBanner: true,
  shouldShowList: true,
};

export async function requestPushPermission(): Promise<PushPermissionStatus> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return "unavailable";

  const { status: existing } = await NotificationsModule.getPermissionsAsync();
  if (existing === "granted") return "granted";

  const { status } = await NotificationsModule.requestPermissionsAsync();
  return status as PushPermissionStatus;
}

export async function getNativeDevicePushToken(): Promise<NativePushToken | null> {
  const NotificationsModule = getNotificationsModule();
  if (!NotificationsModule) return null;

  try {
    const { type, data } = await NotificationsModule.getDevicePushTokenAsync();
    const provider = type === "ios" ? "apns" : "fcm";
    return { provider, token: data };
  } catch (err) {
    console.error("[SuprSend] Error getting native device push token:", err);
    return null;
  }
}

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

export async function registerForPushNotifications(
  options: RegisterForPushNotificationsOptions = {},
): Promise<NativePushToken | null> {
  const { setupAndroidChannel = setupDefaultAndroidChannel } = options;

  // Android 13+ requires a channel before the permission prompt will show.
  if (Platform.OS === "android") {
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

  return getNativeDevicePushToken();
}

export function getSuprSendNotificationId(
  notification: Notification,
): string | undefined {
  if (Platform.OS === "ios") {
    const trigger = notification.request.trigger as
      | { payload?: Record<string, unknown> }
      | undefined;
    const data = trigger?.payload;
    if (!data) return undefined;
    const id = data["nid"];
    return typeof id === "string" ? id : undefined;
  }

  if (Platform.OS === "android") {
    const data = notification.request.content.data;
    if (!data) return undefined;
    const raw = data["supr_send_n_pl"];
    if (!raw) return undefined;
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      const id = parsed?.id;
      return typeof id === "string" ? id : undefined;
    } catch {
      return undefined;
    }
  }

  return undefined;
}

export function isSuprSendNotification(notification: Notification): boolean {
  if (Platform.OS === "android") {
    const data = notification.request.content.data;
    if (!data) return false;
    return !!data?.supr_send_n_pl;
  }
  if (Platform.OS === "ios") {
    const trigger = notification.request.trigger as
      | { payload?: Record<string, unknown> }
      | undefined;
    const data = trigger?.payload;
    if (!data) return false;
    return data.via_suprsend === true;
  }
  return false;
}
