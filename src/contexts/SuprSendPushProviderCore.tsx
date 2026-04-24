import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useSuprSendClient,
  useAuthenticateUser,
} from "@suprsend/react-core";

import type {
  Notification,
  NotificationResponse,
  SuprSendPushContextValue,
  SuprSendPushProviderCoreProps,
} from "../types";
import { getPersistedDeviceId } from "../utils/deviceId";
import { getNotificationsModule } from "../utils/getNotificationsModule";
import {
  registerTokenWithSuprSend,
  unregisterTokenWithSuprSend,
} from "../utils/registerToken";
import { trackEngagementSafe } from "../utils/trackEngagement";
import {
  DEFAULT_NOTIFICATION_BEHAVIOR,
  registerForPushNotifications as registerForPushNotificationsUtil,
  setupDefaultAndroidChannel,
} from "../utils/pushUtils";
import { SuprSendPushContext } from "./pushContext";

export const SuprSendPushProviderCore: React.FC<
  SuprSendPushProviderCoreProps
> = ({
  children,
  kind,
  autoRegister = true,
  customNotificationHandler,
  setupAndroidNotificationChannel = setupDefaultAndroidChannel,
}) => {
  const client = useSuprSendClient();
  const { authenticatedUser } = useAuthenticateUser();

  const [token, setToken] = useState<string | null>(null);
  const [tokenProvider, setTokenProvider] = useState<
    "apns" | "fcm" | "expo" | null
  >(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  const receivedListeners = useRef<Set<(n: Notification) => void>>(new Set());
  const tappedListeners = useRef<Set<(r: NotificationResponse) => void>>(
    new Set(),
  );

  const subscribeReceived = useCallback((fn: (n: Notification) => void) => {
    receivedListeners.current.add(fn);
    return () => {
      receivedListeners.current.delete(fn);
    };
  }, []);

  const subscribeTapped = useCallback(
    (fn: (r: NotificationResponse) => void) => {
      tappedListeners.current.add(fn);
      return () => {
        tappedListeners.current.delete(fn);
      };
    },
    [],
  );

  const register = useCallback(async (): Promise<string | null> => {
    try {
      const result = await registerForPushNotificationsUtil({
        mode: kind,
        setupAndroidChannel: setupAndroidNotificationChannel,
      });
      if (!result) return null;

      const nextProvider = result.mode === "expo" ? "expo" : result.provider;
      const persistedDeviceId = await getPersistedDeviceId();

      if (!client.isIdentified()) {
        console.warn(
          "[SuprSend] Push token obtained but user is not identified yet. " +
            "Token will be registered once identify() is called.",
        );
        setToken(result.token);
        setTokenProvider(nextProvider);
        setDeviceId(persistedDeviceId);
        return result.token;
      }

      const registration =
        result.mode === "expo"
          ? {
              mode: "expo" as const,
              token: result.token,
              deviceId: persistedDeviceId,
            }
          : {
              mode: "native" as const,
              provider: result.provider,
              token: result.token,
              deviceId: persistedDeviceId,
            };

      const resp = await registerTokenWithSuprSend(client, registration);
      if (resp.status === "error") {
        console.error(
          "[SuprSend] Failed to register push token:",
          resp.error?.message ?? "Unknown SuprSend registration error",
        );
        return null;
      }

      setToken(result.token);
      setTokenProvider(nextProvider);
      setDeviceId(persistedDeviceId);
      return result.token;
    } catch (err) {
      console.error("[SuprSend] Push registration failed:", err);
      return null;
    }
  }, [client, kind, setupAndroidNotificationChannel]);

  const unregister = useCallback(async () => {
    if (!token || !tokenProvider) return;
    try {
      const persistedDeviceId = deviceId ?? (await getPersistedDeviceId());
      const input =
        tokenProvider === "expo"
          ? {
              mode: "expo" as const,
              token,
              deviceId: persistedDeviceId,
            }
          : {
              mode: "native" as const,
              provider: tokenProvider,
              token,
              deviceId: persistedDeviceId,
            };
      await unregisterTokenWithSuprSend(client, input);
    } catch (err) {
      console.warn("[SuprSend] Failed to unregister push token:", err);
    } finally {
      setToken(null);
      setTokenProvider(null);
      setDeviceId(null);
    }
  }, [client, token, tokenProvider, deviceId]);

  // Foreground behavior handler — singleton on the native side, so
  // rebind only when the custom handler changes.
  useEffect(() => {
    const mod = getNotificationsModule();
    if (!mod) return;

    mod.setNotificationHandler({
      handleNotification: async (notification: Notification) => {
        if (customNotificationHandler) {
          return customNotificationHandler(notification);
        }
        return DEFAULT_NOTIFICATION_BEHAVIOR;
      },
    });
  }, [customNotificationHandler]);

  // Auto-register once the user is authenticated.
  useEffect(() => {
    if (!autoRegister) return;
    if (!authenticatedUser) return;

    let cancelled = false;
    (async () => {
      await register();
      if (cancelled) return;
    })();

    return () => {
      cancelled = true;
    };
  }, [autoRegister, authenticatedUser, register]);

  // Notification listeners — fan out to subscribed handlers.
  useEffect(() => {
    const mod = getNotificationsModule();
    if (!mod) return;

    const received = mod.addNotificationReceivedListener((notification) => {
      trackEngagementSafe(client, notification, "$notification_delivered");
      receivedListeners.current.forEach((handler) => {
        try {
          handler(notification);
        } catch (err) {
          console.error("[SuprSend] notification-received handler threw:", err);
        }
      });
    });

    const tapped = mod.addNotificationResponseReceivedListener((response) => {
      trackEngagementSafe(
        client,
        response.notification,
        "$notification_clicked",
      );
      tappedListeners.current.forEach((handler) => {
        try {
          handler(response);
        } catch (err) {
          console.error("[SuprSend] notification-tapped handler threw:", err);
        }
      });
    });

    return () => {
      received.remove();
      tapped.remove();
    };
  }, [client]);

  const value = useMemo<SuprSendPushContextValue>(
    () => ({
      register,
      unregister,
      subscribeReceived,
      subscribeTapped,
    }),
    [register, unregister, subscribeReceived, subscribeTapped],
  );

  return (
    <SuprSendPushContext.Provider value={value}>
      {children}
    </SuprSendPushContext.Provider>
  );
};
