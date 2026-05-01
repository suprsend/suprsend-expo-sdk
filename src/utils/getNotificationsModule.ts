import type { ExpoNotificationsModule } from '../types';

// Lazy require: eager import crashes the JS bundle on Android Expo Go (SDK 53+).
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
