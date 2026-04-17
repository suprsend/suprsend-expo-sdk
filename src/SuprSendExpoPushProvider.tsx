import React from 'react';

import { SuprSendPushProviderCore } from './pushProviderCore';
import type { SuprSendExpoPushProviderProps } from './types';

export type { SuprSendExpoPushProviderProps } from './types';

/**
 * Provider for Expo push tokens, delivered via Expo's push service.
 * Use this only if your SuprSend workspace is configured with the
 * matching Expo push vendor. For production, prefer
 * `SuprSendNativePushProvider`.
 */
export const SuprSendExpoPushProvider: React.FC<
  SuprSendExpoPushProviderProps
> = (props) => {
  return <SuprSendPushProviderCore {...props} kind="expo" />;
};
