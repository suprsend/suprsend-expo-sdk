import type { CachedToken } from "../types";
import { uuidv4 } from ".";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let SecureStore: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SecureStore = require("expo-secure-store");
} catch {
  // Fall back to in-memory below.
}

const memoryFallback = new Map<string, string>();

async function secureGet(key: string): Promise<string | null> {
  if (SecureStore?.getItemAsync) {
    try {
      const value = await SecureStore.getItemAsync(key);
      return value ?? null;
    } catch (err) {
      console.warn("[SuprSend] SecureStore read failed", err);
    }
  }
  return memoryFallback.get(key) ?? null;
}

async function secureSet(key: string, value: string): Promise<void> {
  if (SecureStore?.setItemAsync) {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch (err) {
      console.warn("[SuprSend] SecureStore write failed", err);
    }
  }
  memoryFallback.set(key, value);
}

async function secureDelete(key: string): Promise<void> {
  if (SecureStore?.deleteItemAsync) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch (err) {
      console.warn("[SuprSend] SecureStore delete failed", err);
    }
  }
  memoryFallback.delete(key);
}

// ---------------------------------------------------------------------------
// Device ID — stable per install, generated on first use
// ---------------------------------------------------------------------------

const DEVICE_ID_KEY = "suprsend_expo_device_id";

export async function getPersistedDeviceId(): Promise<string> {
  const existing = await secureGet(DEVICE_ID_KEY);
  if (existing) return existing;
  const fresh = uuidv4();
  await secureSet(DEVICE_ID_KEY, fresh);
  return fresh;
}

export async function clearPersistedDeviceId(): Promise<void> {
  await secureDelete(DEVICE_ID_KEY);
}

// ---------------------------------------------------------------------------
// Last registered push token — keyed per user so logins don't collide
// ---------------------------------------------------------------------------

const TOKEN_KEY_PREFIX = "suprsend_expo_last_token_";

function tokenKey(distinctId: string): string {
  return `${TOKEN_KEY_PREFIX}${distinctId}`;
}

export async function getLastRegisteredToken(
  distinctId: string,
): Promise<CachedToken | null> {
  const raw = await secureGet(tokenKey(distinctId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CachedToken;
  } catch {
    return null;
  }
}

export async function saveLastRegisteredToken(
  distinctId: string,
  entry: CachedToken,
): Promise<void> {
  await secureSet(tokenKey(distinctId), JSON.stringify(entry));
}

export async function clearLastRegisteredToken(
  distinctId: string,
): Promise<void> {
  await secureDelete(tokenKey(distinctId));
}
