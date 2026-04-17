import {
  useSuprSendClient,
  useAuthenticateUser,
} from '@suprsend/react-core';
import type { SuprSend } from '@suprsend/web-sdk';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { getPersistedDeviceId } from './deviceId';
import {
  type Notification,
  type NotificationBehavior,
  type NotificationResponse,
  getNotificationsModule,
} from './getNotificationsModule';
import {
  registerTokenWithSuprSend,
  unregisterTokenWithSuprSend,
} from './registerToken';
import type {
  PushRegistrationStatus,
  SuprSendPushStatus,
} from './types';
import {
  DEFAULT_NOTIFICATION_BEHAVIOR,
  getSuprSendNotificationId,
  isSuprSendNotification,
  registerForPushNotifications as registerForPushNotificationsUtil,
  setupDefaultAndroidChannel,
} from './utils';

type PushKind = 'native' | 'expo';

interface SuprSendPushContextValue {
  status: SuprSendPushStatus;
  register: () => Promise<string | null>;
  unregister: () => Promise<void>;
  subscribeReceived: (fn: (n: Notification) => void) => () => void;
  subscribeTapped: (fn: (r: NotificationResponse) => void) => () => void;
}

const SuprSendPushContext = createContext<
  SuprSendPushContextValue | undefined
>(undefined);

export function useSuprSendPushContext(
  hookName: string
): SuprSendPushContextValue {
  const ctx = useContext(SuprSendPushContext);
  if (!ctx) {
    throw new Error(
      `[SuprSend] ${hookName} must be used inside <SuprSendNativePushProvider> or <SuprSendExpoPushProvider>.`
    );
  }
  return ctx;
}

async function trackEngagementSafe(
  client: SuprSend,
  notification: Notification,
  event: '$notification_delivered' | '$notification_clicked'
): Promise<void> {
  try {
    if (!isSuprSendNotification(notification)) return;
    const nId = getSuprSendNotificationId(notification);
    await client.track(event, {
      notification_id: nId,
      channel: 'push',
    });
  } catch (err) {
    // Non-fatal — analytics must not break notification handling.
    console.warn('[SuprSend] Engagement tracking failed:', err);
  }
}

export interface SuprSendPushProviderCoreProps {
  children: React.ReactNode;
  kind: PushKind;
  autoRegister?: boolean;
  customNotificationHandler?: (
    notification: Notification
  ) => Promise<NotificationBehavior> | NotificationBehavior;
  setupAndroidNotificationChannel?: () => Promise<void>;
  trackEngagement?: boolean;
}

export const SuprSendPushProviderCore: React.FC<
  SuprSendPushProviderCoreProps
> = ({
  children,
  kind,
  autoRegister = true,
  customNotificationHandler,
  setupAndroidNotificationChannel = setupDefaultAndroidChannel,
  trackEngagement = true,
}) => {
  const client = useSuprSendClient();
  const { authenticatedUser } = useAuthenticateUser();

  const [token, setToken] = useState<string | null>(null);
  const [tokenProvider, setTokenProvider] = useState<
    'apns' | 'fcm' | 'expo' | null
  >(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [registrationStatus, setRegistrationStatus] =
    useState<PushRegistrationStatus>('idle');
  const [error, setError] = useState<Error | null>(null);

  const receivedListeners = useRef<Set<(n: Notification) => void>>(new Set());
  const tappedListeners = useRef<Set<(r: NotificationResponse) => void>>(
    new Set()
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
    []
  );

  const register = useCallback(async (): Promise<string | null> => {
    setRegistrationStatus('registering');
    setError(null);
    try {
      const result = await registerForPushNotificationsUtil({
        mode: kind,
        setupAndroidChannel: setupAndroidNotificationChannel,
      });
      if (!result) {
        setRegistrationStatus('idle');
        return null;
      }

      const nextProvider = result.mode === 'expo' ? 'expo' : result.provider;
      const persistedDeviceId = await getPersistedDeviceId();

      if (!client.isIdentified()) {
        // We have a token but no user — hold off on the server-side
        // append until the user identifies. The auto-register effect
        // will retry once `authenticatedUser` flips.
        console.warn(
          '[SuprSend] Push token obtained but user is not identified yet. ' +
            'Token will be registered once identify() is called.'
        );
        setToken(result.token);
        setTokenProvider(nextProvider);
        setDeviceId(persistedDeviceId);
        setRegistrationStatus('idle');
        return result.token;
      }

      const registration =
        result.mode === 'expo'
          ? {
              mode: 'expo' as const,
              token: result.token,
              deviceId: persistedDeviceId,
            }
          : {
              mode: 'native' as const,
              provider: result.provider,
              token: result.token,
              deviceId: persistedDeviceId,
            };

      const resp = await registerTokenWithSuprSend(client, registration);
      if (resp.status === 'error') {
        const e = new Error(
          resp.error?.message ?? 'Unknown SuprSend registration error'
        );
        console.error('[SuprSend] Failed to register push token:', e);
        setError(e);
        setRegistrationStatus('error');
        return null;
      }

      setToken(result.token);
      setTokenProvider(nextProvider);
      setDeviceId(persistedDeviceId);
      setRegistrationStatus('registered');
      return result.token;
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      console.error('[SuprSend] Push registration failed:', e);
      setError(e);
      setRegistrationStatus('error');
      return null;
    }
  }, [client, kind, setupAndroidNotificationChannel]);

  const unregister = useCallback(async () => {
    if (!token || !tokenProvider) return;
    try {
      const persistedDeviceId = deviceId ?? (await getPersistedDeviceId());
      const input =
        tokenProvider === 'expo'
          ? {
              mode: 'expo' as const,
              token,
              deviceId: persistedDeviceId,
            }
          : {
              mode: 'native' as const,
              provider: tokenProvider,
              token,
              deviceId: persistedDeviceId,
            };
      await unregisterTokenWithSuprSend(client, input);
    } catch (err) {
      console.warn('[SuprSend] Failed to unregister push token:', err);
    } finally {
      setToken(null);
      setTokenProvider(null);
      setDeviceId(null);
      setRegistrationStatus('idle');
      setError(null);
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
      if (trackEngagement) {
        trackEngagementSafe(client, notification, '$notification_delivered');
      }
      receivedListeners.current.forEach((handler) => {
        try {
          handler(notification);
        } catch (err) {
          console.error(
            '[SuprSend] notification-received handler threw:',
            err
          );
        }
      });
    });

    const tapped = mod.addNotificationResponseReceivedListener((response) => {
      if (trackEngagement) {
        trackEngagementSafe(
          client,
          response.notification,
          '$notification_clicked'
        );
      }
      tappedListeners.current.forEach((handler) => {
        try {
          handler(response);
        } catch (err) {
          console.error('[SuprSend] notification-tapped handler threw:', err);
        }
      });
    });

    return () => {
      received.remove();
      tapped.remove();
    };
  }, [client, trackEngagement]);

  const value = useMemo<SuprSendPushContextValue>(
    () => ({
      status: {
        token,
        tokenProvider,
        deviceId,
        status: registrationStatus,
        error,
      },
      register,
      unregister,
      subscribeReceived,
      subscribeTapped,
    }),
    [
      token,
      tokenProvider,
      deviceId,
      registrationStatus,
      error,
      register,
      unregister,
      subscribeReceived,
      subscribeTapped,
    ]
  );

  return (
    <SuprSendPushContext.Provider value={value}>
      {children}
    </SuprSendPushContext.Provider>
  );
};
