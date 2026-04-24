// Register a native FCM/APNs token (or Expo token) with SuprSend as a user channel.

import type { SuprSend } from "@suprsend/react-core";

import type { PushEventApiResponse, RegisterTokenInput } from "../types";

function uuid(): string {
  const bytes = new Uint8Array(16);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g: any = (globalThis as any).crypto;
  if (g?.getRandomValues) g.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
    .slice(6, 8)
    .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

function buildChannelPayload(input: RegisterTokenInput) {
  const { mode, provider, token, deviceId } = input;

  if (mode === "expo") {
    // SuprSend's Expo channel key — matches the convention they use for
    // native channels ($iospush/$androidpush). Consumers with a different
    // dashboard configuration can override `pushKey` on the provider.
    return {
      $expo_push: token,
      $id_provider: "expo",
      $device_id: deviceId,
    };
  }

  if (provider === "apns") {
    return {
      $iospush: token,
      $id_provider: "apns",
      $device_id: deviceId,
    };
  }

  return {
    $androidpush: token,
    $id_provider: "fcm",
    $device_id: deviceId,
  };
}

/**
 * Append the token to the user's channels. Idempotent on the server —
 * the same token+device_id pair will be upserted, not duplicated.
 */
export async function registerTokenWithSuprSend(
  client: SuprSend,
  input: RegisterTokenInput,
): Promise<PushEventApiResponse> {
  if (!client.isIdentified()) {
    return {
      status: "error",
      error: {
        type: "validation_error",
        message:
          "User is not identified. Call identify() before registering a push token.",
      },
    };
  }

  const channel = buildChannelPayload(input);

  return client.eventApi({
    distinct_id: client.distinctId,
    $insert_id: uuid(),
    $time: Date.now(),
    $append: channel,
  }) as Promise<PushEventApiResponse>;
}

/**
 * Remove a token from the user's channels. Call this on logout, or
 * when the device token rotates and the old one should be cleaned up.
 */
export async function unregisterTokenWithSuprSend(
  client: SuprSend,
  input: RegisterTokenInput,
): Promise<PushEventApiResponse> {
  if (!client.isIdentified()) {
    return {
      status: "error",
      error: {
        type: "validation_error",
        message: "User is not identified.",
      },
    };
  }

  const channel = buildChannelPayload(input);

  return client.eventApi({
    distinct_id: client.distinctId,
    $insert_id: uuid(),
    $time: Date.now(),
    $remove: channel,
  }) as Promise<PushEventApiResponse>;
}
