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

        if (!force) {
          const cached = await getLastRegisteredToken(distinctId);
          if (
            cached &&
            cached.token === result.token &&
            cached.provider === result.provider &&
            cached.deviceId === persistedDeviceId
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

        await saveLastRegisteredToken(distinctId, {
          token: result.token,
          provider: result.provider,
          deviceId: persistedDeviceId,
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
        await clearLastRegisteredToken(String(client.distinctId));
      }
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

  // Auto-register once the user is authenticated. Track the previous auth
  // value so we can distinguish a login transition (unauthenticated → authenticated
  // during this mount, must always register) from a cold-start resume (already
  // authenticated on first render, cache-gated).
  const prevAuthRef = useRef(authenticatedUser);
  useEffect(() => {
    const wasAuthenticated = Boolean(prevAuthRef.current);
    const isAuthenticated = Boolean(authenticatedUser);
    prevAuthRef.current = authenticatedUser;

    if (!autoRegister) return;
    if (!isAuthenticated) return;

    const isLoginTransition = !wasAuthenticated && isAuthenticated;

    let cancelled = false;
    (async () => {
      await register({ force: isLoginTransition });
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
