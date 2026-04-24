import { createContext, useContext } from "react";

import type { SuprSendPushContextValue } from "../types";

export const SuprSendPushContext = createContext<
  SuprSendPushContextValue | undefined
>(undefined);

export function useSuprSendPushContext(): SuprSendPushContextValue {
  const ctx = useContext(SuprSendPushContext);
  if (!ctx) {
    throw new Error(
      "[SuprSend] useSuprSendPushNotifications must be used inside <SuprSendPushProvider>.",
    );
  }
  return ctx;
}
