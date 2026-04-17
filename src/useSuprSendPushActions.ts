import { useMemo } from 'react';

import { useSuprSendPushContext } from './pushProviderCore';
import type { SuprSendPushActions } from './types';

/**
 * Imperative push actions — `register()` and `unregister()`. Use this
 * when you want to kick off registration manually (e.g. after an
 * onboarding step) or tear it down on logout.
 */
export function useSuprSendPushActions(): SuprSendPushActions {
  const ctx = useSuprSendPushContext('useSuprSendPushActions');
  return useMemo(
    () => ({ register: ctx.register, unregister: ctx.unregister }),
    [ctx.register, ctx.unregister]
  );
}
