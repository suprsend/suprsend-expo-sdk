import { useMemo } from "react";

import type { SuprSendPushNotifications } from "../types";
import { useSuprSendPushContext } from "./usePushContext";

export function useSuprSendPushNotifications(): SuprSendPushNotifications {
  const ctx = useSuprSendPushContext();

  return useMemo(
    () => ({
      registerPushNotification: () => ctx.register({ force: true }),
      unregisterPushNotification: ctx.unregister,
      onPushNotificationReceived: ctx.subscribeReceived,
      onPushNotificationTapped: ctx.subscribeTapped,
    }),
    [ctx.register, ctx.unregister, ctx.subscribeReceived, ctx.subscribeTapped],
  );
}
