import React from "react";

import { SuprSendPushProviderCore } from "./SuprSendPushProviderCore";
import type { SuprSendExpoPushProviderProps } from "../types";

/**
 * Provider for Expo push tokens, delivered via Expo's push service.
 */
export const SuprSendExpoPushProvider: React.FC<
  SuprSendExpoPushProviderProps
> = (props) => {
  return <SuprSendPushProviderCore {...props} kind="expo" />;
};
