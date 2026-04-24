import React from "react";

import { SuprSendPushProviderCore } from "./SuprSendPushProviderCore";
import type { SuprSendNativePushProviderProps } from "../types";

/**
 * Provider for native push tokens — FCM on Android, APNs on iOS.
 */
export const SuprSendNativePushProvider: React.FC<
  SuprSendNativePushProviderProps
> = (props) => {
  return <SuprSendPushProviderCore {...props} kind="native" />;
};
