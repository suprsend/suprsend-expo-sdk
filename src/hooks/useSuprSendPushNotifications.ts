import { useMemo } from "react";
import { useSuprSendPushContext } from "../contexts/pushContext";
import type { SuprSendPushNotifications } from "../types";

export function useSuprSendPushNotifications(): SuprSendPushNotifications {
  const ctx = useSuprSendPushContext("useSuprSendPushNotifications");
  return useMemo(
    () => ({
      registerPushNotification: ctx.register,
      unregisterPushNotification: ctx.unregister,
      onPushNotificationReceived: ctx.subscribeReceived,
      onPushNotificationTapped: ctx.subscribeTapped,
    }),
    [ctx.register, ctx.unregister, ctx.subscribeReceived, ctx.subscribeTapped],
  );
}
