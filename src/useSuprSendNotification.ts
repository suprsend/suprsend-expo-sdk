import { useEffect, useRef } from 'react';

import { useSuprSendPushContext } from './pushProviderCore';
import type { UseSuprSendNotificationOptions } from './types';

/**
 * React to incoming push notifications declaratively. Pass `onReceived`
 * (foreground push) and/or `onTapped` (user opened a notification).
 * Subscriptions are bound to the component lifecycle — no manual
 * cleanup required.
 *
 * Multiple components can call this hook independently; each receives
 * every notification.
 */
export function useSuprSendNotification(
  options: UseSuprSendNotificationOptions
): void {
  const ctx = useSuprSendPushContext('useSuprSendNotification');

  // Keep the latest handlers without re-subscribing on every render —
  // inline arrow props are the common case.
  const optsRef = useRef(options);
  useEffect(() => {
    optsRef.current = options;
  }, [options]);

  useEffect(() => {
    const offReceived = ctx.subscribeReceived((n) => {
      optsRef.current.onReceived?.(n);
    });
    const offTapped = ctx.subscribeTapped((r) => {
      optsRef.current.onTapped?.(r);
    });
    return () => {
      offReceived();
      offTapped();
    };
  }, [ctx]);
}
