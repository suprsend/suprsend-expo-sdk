import React from 'react';

import { SuprSendPushProviderCore } from './pushProviderCore';
import type { SuprSendNativePushProviderProps } from './types';

export type { SuprSendNativePushProviderProps } from './types';

/**
 * Provider for native push tokens — FCM on Android, APNs on iOS.
 * Tokens flow directly to SuprSend, matching SuprSend's native
 * Android/iOS SDK behavior. Recommended for production.
 */
export const SuprSendNativePushProvider: React.FC<
  SuprSendNativePushProviderProps
> = (props) => {
  return <SuprSendPushProviderCore {...props} kind="native" />;
};
