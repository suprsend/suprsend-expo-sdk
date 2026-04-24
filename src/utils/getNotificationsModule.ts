/**
 * Lazy, failure-tolerant loader for `expo-notifications`.
 *
 * Starting with Expo SDK 53, Android push support was removed from Expo Go.
 * Requiring the module eagerly throws in that environment and crashes the
 * JS bundle at parse time. We require it lazily so consumers still get a
 * usable library (feed continues to work) with a clear console warning
 * instead of a hard crash.
 */

import type { ExpoNotificationsModule } from '../types';

let cached: ExpoNotificationsModule | null | undefined = undefined;
let warned = false;

export function getNotificationsModule(): ExpoNotificationsModule | null {
  if (cached !== undefined) return cached;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as ExpoNotificationsModule;
    cached = mod;
    return cached;
  } catch (err) {
    cached = null;
    if (!warned) {
      warned = true;
      console.warn(
        '[SuprSend] expo-notifications could not be loaded. Push ' +
          'notifications will be disabled. This is expected on Android ' +
          'Expo Go (SDK 53+). Use a development build to enable push.',
        err
      );
    }
    return null;
  }
}
