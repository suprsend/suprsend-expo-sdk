import type { SuprSend } from "@suprsend/react-core";

import type {
  IosPushChannelPayload,
  Notification,
  PushChannelPayload,
  SuprSendApiResponse,
  RegisterTokenInput,
} from "../types";
import { getSuprSendNotificationId, isSuprSendNotification, uuidv4 } from ".";
import * as Application from "expo-application";

function buildChannelPayload(input: RegisterTokenInput): PushChannelPayload {
  const { provider, token, deviceId } = input;

  if (provider === "apns") {
    const payload: IosPushChannelPayload = {
      $iospush: token,
      $id_provider: "apns",
      $device_id: deviceId,
    };
    if (Application.applicationId) {
      payload["$bundle_id"] = Application.applicationId;
    }
    return payload;
  }

  return {
    $androidpush: token,
    $id_provider: "fcm",
    $device_id: deviceId,
  };
}

export interface TokenTenantOptions {
  // Tenant to attach to / detach from. Defaults to the client's active tenant.
  tenantId?: string | null;
}

function resolveTenantId(
  client: SuprSend,
  options?: TokenTenantOptions,
): string | null {
  if (options && "tenantId" in options) return options.tenantId ?? null;
  return client.tenantId || null;
}

// Idempotent on the server — same token+device_id is upserted, not duplicated.
// tenant_id scopes the channel to a tenant, same as web-sdk user events.
export async function registerTokenWithSuprSend(
  client: SuprSend,
  input: RegisterTokenInput,
  options?: TokenTenantOptions,
): Promise<SuprSendApiResponse> {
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
    $insert_id: uuidv4(),
    $time: Date.now(),
    tenant_id: resolveTenantId(client, options),
    $append: channel,
  }) as Promise<SuprSendApiResponse>;
}

export async function unregisterTokenWithSuprSend(
  client: SuprSend,
  input: RegisterTokenInput,
  options?: TokenTenantOptions,
): Promise<SuprSendApiResponse> {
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
    $insert_id: uuidv4(),
    $time: Date.now(),
    tenant_id: resolveTenantId(client, options),
    $remove: channel,
  }) as Promise<SuprSendApiResponse>;
}

export async function trackEngagementSafe(
  client: SuprSend,
  notification: Notification,
  event: "$notification_delivered" | "$notification_clicked",
): Promise<void> {
  try {
    if (!isSuprSendNotification(notification)) return;
    const nId = getSuprSendNotificationId(notification);

    const { host, publicApiKey } = client;
    if (!host || !publicApiKey) return;

    const body: Record<string, unknown> = {
      event,
      $insert_id: uuidv4(),
      $time: Date.now(),
      properties: { id: nId },
    };

    const resp = await fetch(`${host}/v2/event`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: publicApiKey,
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      console.warn(
        `[SuprSend] Engagement tracking failed: HTTP ${resp.status}`,
      );
    }
  } catch (err) {
    console.warn("[SuprSend] Engagement tracking failed:", err);
  }
}
