import type { SuprSend } from "@suprsend/react-core";

import type { Notification } from "../types";
import {
  getSuprSendNotificationId,
  isSuprSendNotification,
} from "./pushUtils";

export async function trackEngagementSafe(
  client: SuprSend,
  notification: Notification,
  event: "$notification_delivered" | "$notification_clicked",
): Promise<void> {
  try {
    if (!isSuprSendNotification(notification)) return;
    const nId = getSuprSendNotificationId(notification);
    await client.track(event, {
      notification_id: nId,
      channel: "push",
    });
  } catch (err) {
    // Non-fatal — analytics must not break notification handling.
    console.warn("[SuprSend] Engagement tracking failed:", err);
  }
}
