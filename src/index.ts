export * from "@suprsend/react-core";

export * from "./types";

export { SuprSendNativePushProvider } from "./contexts/SuprSendNativePushProvider";
export { SuprSendExpoPushProvider } from "./contexts/SuprSendExpoPushProvider";

export { useSuprSendPushNotifications } from "./hooks/useSuprSendPushNotifications";

export {
  DEFAULT_NOTIFICATION_BEHAVIOR,
  getExpoPushToken,
  getNativeDevicePushToken,
  getProjectId,
  getSuprSendNotificationId,
  isPushNotificationSupported,
  isSuprSendNotification,
  requestPushPermission,
  setupDefaultAndroidChannel,
} from "./utils/pushUtils";

export {
  registerTokenWithSuprSend,
  unregisterTokenWithSuprSend,
} from "./utils/registerToken";

export { getPersistedDeviceId, clearPersistedDeviceId } from "./utils/deviceId";
