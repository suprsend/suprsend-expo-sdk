/**
 * Register a native FCM/APNs token (or Expo token) with SuprSend as a
 * user channel.
 *
 * Why we reach past `client.user.append(...)`:
 * The web SDK's public `user.append()` strips reserved keys (anything
 * starting with `$`), so `{ $androidpush: token }` would be silently
 * dropped. The SDK has an internal `appendInternal` that bypasses this
 * but it's private. What IS public is `client.eventApi(payload)`, which
 * accepts any well-formed event — including the exact `$append` wire
 * format that `addWebPush` builds internally. So we emit the same shape.
 *
 * Payload shape (verified against web-sdk's addWebPush):
 *   {
 *     event: '$append',
 *     $insert_id: <uuid>,
 *     $time: <epoch ms>,
 *     distinct_id: <current user>,
 *     properties: {
 *       $androidpush: <token>,       // or $iospush, or $expo_push
 *       $id_provider: 'fcm',          // or 'apns' or 'expo'
 *       $device_id: <persisted uuid>,
 *     }
 *   }
 */

import type { SuprSend } from "@suprsend/web-sdk";

import type { PushProviderMode } from "./utils";

// Minimal shape for the ApiResponse return type — we don't import it
// from web-sdk to keep this file independent of version drift.
interface ApiResponse {
  status: "success" | "error";
  body?: unknown;
  statusCode?: number;
  error?: { type?: string; message?: string };
}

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

export interface RegisterTokenInput {
  mode: PushProviderMode;
  /** For native mode: 'apns' | 'fcm'. Ignored for Expo mode. */
  provider?: "apns" | "fcm";
  token: string;
  deviceId: string;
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
): Promise<ApiResponse> {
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

  const properties = buildChannelPayload(input);

  return client.eventApi({
    event: "$append",
    $insert_id: uuid(),
    $time: Date.now(),
    distinct_id: client.distinctId,
    properties,
  }) as Promise<ApiResponse>;
}

/**
 * Remove a token from the user's channels. Call this on logout, or
 * when the device token rotates and the old one should be cleaned up.
 */
export async function unregisterTokenWithSuprSend(
  client: SuprSend,
  input: RegisterTokenInput,
): Promise<ApiResponse> {
  if (!client.isIdentified()) {
    return {
      status: "error",
      error: {
        type: "validation_error",
        message: "User is not identified.",
      },
    };
  }

  const properties = buildChannelPayload(input);

  return client.eventApi({
    event: "$remove",
    $insert_id: uuid(),
    $time: Date.now(),
    distinct_id: client.distinctId,
    properties,
  }) as Promise<ApiResponse>;
}
