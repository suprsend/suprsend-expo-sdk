import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSuprSendClient, useAuthenticateUser } from "@suprsend/react-core";

import { SuprSendPushContext } from "../hooks/usePushContext";
import type {
  NativeTokenProvider,
  Notification,
  NotificationReceivedHandler,
  NotificationTappedHandler,
  SuprSendPushContextValue,
  SuprSendPushProviderProps,
} from "../types";
import {
  DEFAULT_NOTIFICATION_BEHAVIOR,
  clearLastRegisteredToken,
  getLastRegisteredToken,
  getNotificationsModule,
  getPersistedDeviceId,
  registerForPushNotifications,
  registerTokenWithSuprSend,
  saveLastRegisteredToken,
  setupDefaultAndroidChannel,
  trackEngagementSafe,
  unregisterTokenWithSuprSend,
} from "../utils";

export const SuprSendPushProvider: React.FC<SuprSendPushProviderProps> = ({
  children,
  autoRegister = true,
  customNotificationHandler,
  setupAndroidNotificationChannel = setupDefaultAndroidChannel,
}) => {
  const client = useSuprSendClient();
  const { authenticatedUser } = useAuthenticateUser();

  const [token, setToken] = useState<string | null>(null);
  const [tokenProvider, setTokenProvider] =
    useState<NativeTokenProvider | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  const receivedListeners = useRef<Set<NotificationReceivedHandler>>(new Set());
  const tappedListeners = useRef<Set<NotificationTappedHandler>>(new Set());
  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  const coldStartConsumedRef = useRef(false);

  const subscribeReceived = useCallback((fn: NotificationReceivedHandler) => {
    receivedListeners.current.add(fn);
    return () => {
      receivedListeners.current.delete(fn);
    };
  }, []);

  const subscribeTapped = useCallback((fn: NotificationTappedHandler) => {
    tappedListeners.current.add(fn);
    return () => {
      tappedListeners.current.delete(fn);
    };
  }, []);

  const register = useCallback(
    async (options?: { force?: boolean }): Promise<string | null> => {
      const force = options?.force ?? false;
      try {
        const result = await registerForPushNotifications({
          setupAndroidChannel: setupAndroidNotificationChannel,
        });
        if (!result) return null;

        const persistedDeviceId = await getPersistedDeviceId();

        if (!client.isIdentified()) {
          console.warn(
            "[SuprSend] Push token obtained but user is not identified yet. " +
              "Token will be registered once identify() is called.",
          );
          setToken(result.token);
          setTokenProvider(result.provider);
          setDeviceId(persistedDeviceId);
          return result.token;
        }

        const distinctId = String(client.distinctId);
        const tenantId = client.tenantId ?? null;

        if (!force) {
          const cached = await getLastRegisteredToken();
          if (
            cached &&
            cached.distinctId === distinctId &&
            cached.token === result.token &&
            cached.deviceId === persistedDeviceId &&
            (cached.tenantId ?? null) === tenantId
          ) {
            setToken(result.token);
            setTokenProvider(result.provider);
            setDeviceId(persistedDeviceId);
            return result.token;
          }
        }

        const resp = await registerTokenWithSuprSend(client, {
          provider: result.provider,
          token: result.token,
          deviceId: persistedDeviceId,
        });
        if (resp.status === "error") {
          console.error(
            "[SuprSend] Failed to register push token:",
            resp.error?.message ?? "Unknown SuprSend registration error",
          );
          return null;
        }

        await saveLastRegisteredToken({
          distinctId,
          token: result.token,
          deviceId: persistedDeviceId,
          tenantId,
          provider: result.provider,
        });

        setToken(result.token);
        setTokenProvider(result.provider);
        setDeviceId(persistedDeviceId);
        return result.token;
      } catch (err) {
        console.error("[SuprSend] Push registration failed:", err);
        return null;
      }
    },
    [client, setupAndroidNotificationChannel],
  );

  const unregister = useCallback(async () => {
    if (!token || !tokenProvider) return;
    try {
      const persistedDeviceId = deviceId ?? (await getPersistedDeviceId());
      const resp = await unregisterTokenWithSuprSend(client, {
        provider: tokenProvider,
        token,
        deviceId: persistedDeviceId,
      });
      if (resp.status !== "error") {
        await clearLastRegisteredToken();
      }
    } catch (err) {
      console.warn("[SuprSend] Failed to unregister push token:", err);
    } finally {
      setToken(null);
      setTokenProvider(null);
      setDeviceId(null);
    }
  }, [client, token, tokenProvider, deviceId]);

  // Singleton on the native side — rebind only when the handler changes.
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

  useEffect(() => {
    if (!autoRegister) return;
    if (!authenticatedUser) return;

    let cancelled = false;
    (async () => {
      if (cancelled) return;
      await register();
    })();

    return () => {
      cancelled = true;
    };
  }, [autoRegister, authenticatedUser, register]);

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

    const handleTapped = (
      response: Awaited<
        ReturnType<typeof mod.getLastNotificationResponseAsync>
      >,
    ) => {
      if (!response) return;
      const id = response.notification?.request?.identifier;
      if (id) {
        if (handledResponseIdsRef.current.has(id)) return;
        handledResponseIdsRef.current.add(id);
      }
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
    };

    // Cold start: app was killed and launched by tapping a notification.
    // The response fired before this listener could be registered, so we
    // retrieve it explicitly. Only consume it once per process — otherwise
    // re-runs of this effect (e.g. when `client` is replaced on login/logout)
    // would re-deliver the same OS-cached response and trigger duplicate
    // navigation in consumer apps.
    if (!coldStartConsumedRef.current) {
      coldStartConsumedRef.current = true;
      mod.getLastNotificationResponseAsync().then(
        (response) => handleTapped(response),
        (err) =>
          console.error(
            "[SuprSend] getLastNotificationResponseAsync failed:",
            err,
          ),
      );
    }

    const tapped = mod.addNotificationResponseReceivedListener((response) => {
      handleTapped(response);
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
