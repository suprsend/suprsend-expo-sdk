import { useSuprSendPushContext } from './pushProviderCore';
import type { SuprSendPushStatus } from './types';

/**
 * Read the current push registration snapshot: token, provider,
 * lifecycle status, and any registration error.
 */
export function useSuprSendPushStatus(): SuprSendPushStatus {
  return useSuprSendPushContext('useSuprSendPushStatus').status;
}
