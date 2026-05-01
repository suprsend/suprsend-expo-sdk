import type { SuprSend } from "@suprsend/react-core";

import type {
  Notification,
  PushChannelPayload,
  PushEventApiResponse,
  RegisterTokenInput,
} from "../types";
import { getSuprSendNotificationId, isSuprSendNotification, uuidv4 } from ".";

function buildChannelPayload(input: RegisterTokenInput): PushChannelPayload {
  const { provider, token, deviceId } = input;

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

// Idempotent on the server — same token+device_id is upserted, not duplicated.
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
    $insert_id: uuidv4(),
    $time: Date.now(),
    $append: channel,
  }) as Promise<PushEventApiResponse>;
}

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
    $insert_id: uuidv4(),
    $time: Date.now(),
    $remove: channel,
  }) as Promise<PushEventApiResponse>;
}

export async function trackEngagementSafe(
  client: SuprSend,
  notification: Notification,
  event: "$notification_delivered" | "$notification_clicked",
): Promise<void> {
  try {
    if (!isSuprSendNotification(notification)) return;
    const nId = getSuprSendNotificationId(notification);
    await client.eventApi({
      event,
      $insert_id: uuidv4(),
      $time: Date.now(),
      properties: { id: nId },
    });
  } catch (err) {
    // Non-fatal — analytics must not break notification handling.
    console.warn("[SuprSend] Engagement tracking failed:", err);
  }
}
