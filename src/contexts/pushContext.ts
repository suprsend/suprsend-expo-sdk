import { createContext, useContext } from "react";

import type { SuprSendPushContextValue } from "../types";

export const SuprSendPushContext = createContext<
  SuprSendPushContextValue | undefined
>(undefined);

export function useSuprSendPushContext(
  hookName: string,
): SuprSendPushContextValue {
  const ctx = useContext(SuprSendPushContext);
  if (!ctx) {
    throw new Error(
      `[SuprSend] ${hookName} must be used inside <SuprSendNativePushProvider> or <SuprSendExpoPushProvider>.`,
    );
  }
  return ctx;
}
