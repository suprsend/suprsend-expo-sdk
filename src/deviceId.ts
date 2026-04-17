/**
 * Persistent device ID.
 *
 * Why this exists: `@suprsend/web-sdk` stores its device id in
 * `localStorage`, which is a no-op in React Native. On RN that means a
 * fresh UUID is minted on every app launch, which fragments a single
 * user's push subscriptions across many rows server-side.
 *
 * We persist it once per install with `expo-secure-store` and pass it to
 * SuprSend alongside the push token. Secure Store is fine here — the
 * device id isn't a secret, we just want durable storage that survives
 * app updates.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SecureStore: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SecureStore = require('expo-secure-store');
} catch {
  // Fall back to in-memory below.
}

const STORAGE_KEY = 'suprsend_expo_device_id';
let memoryFallback: string | null = null;

function uuidv4(): string {
  // RFC 4122 v4 — simple enough that we don't need a dep.
  // crypto.getRandomValues is available on Hermes and modern JSC.
  const bytes = new Uint8Array(16);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globalCrypto: any = (globalThis as any).crypto;
  if (globalCrypto?.getRandomValues) {
    globalCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return (
    hex.slice(0, 4).join('') +
    '-' +
    hex.slice(4, 6).join('') +
    '-' +
    hex.slice(6, 8).join('') +
    '-' +
    hex.slice(8, 10).join('') +
    '-' +
    hex.slice(10, 16).join('')
  );
}

export async function getPersistedDeviceId(): Promise<string> {
  if (SecureStore?.getItemAsync) {
    try {
      const existing = await SecureStore.getItemAsync(STORAGE_KEY);
      if (existing) return existing;
      const fresh = uuidv4();
      await SecureStore.setItemAsync(STORAGE_KEY, fresh);
      return fresh;
    } catch (err) {
      console.warn(
        '[SuprSend] expo-secure-store failed, falling back to in-memory device id',
        err
      );
    }
  }
  if (!memoryFallback) memoryFallback = uuidv4();
  return memoryFallback;
}

export async function clearPersistedDeviceId(): Promise<void> {
  if (SecureStore?.deleteItemAsync) {
    try {
      await SecureStore.deleteItemAsync(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  memoryFallback = null;
}
