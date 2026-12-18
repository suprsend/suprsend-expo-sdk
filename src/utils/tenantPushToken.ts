import { Platform } from "react-native";
import type { PushTokenAction, SuprSend } from "@suprsend/react-core";

import type { NativeTokenProvider, SuprSendApiResponse } from "../types";
import {
  registerTokenWithSuprSend,
  unregisterTokenWithSuprSend,
} from "./ssEvents";
import {
  clearLastRegisteredToken,
  getLastRegisteredToken,
  saveLastRegisteredToken,
} from "./storage";

const SUCCESS: SuprSendApiResponse = { status: "success" };

function platformProvider(): NativeTokenProvider {
  return Platform.OS === "ios" ? "apns" : "fcm";
}

// Native counterpart of web-sdk changeTenant()'s pushTokenAction for webpush:
// 'none' leaves the token where it is, 'copy' also attaches it to the new
// tenant, 'move' detaches it from its current tenant and attaches it to the new
// one. The token is moved from the tenant it was registered under (saved with
// the token), which is where it actually is.
export async function applyPushTokenActionOnTenantChange(
  client: SuprSend,
  {
    action,
    newTenantId,
  }: { action: PushTokenAction; newTenantId: string | null },
): Promise<SuprSendApiResponse> {
  if (action !== "copy" && action !== "move") return SUCCESS;

  const cached = await getLastRegisteredToken();
  // No push token registered on this device for this user: the tenant switch
  // still succeeds, same as web-sdk without a push subscription.
  if (!cached || cached.distinctId !== String(client.distinctId)) {
    return SUCCESS;
  }

  const fromTenantId = cached.tenantId ?? null;
  if (fromTenantId === newTenantId) return SUCCESS;

  const provider = cached.provider ?? platformProvider();
  const input = { provider, token: cached.token, deviceId: cached.deviceId };

  if (action === "move") {
    const removed = await unregisterTokenWithSuprSend(client, input, {
      tenantId: fromTenantId,
    });
    if (removed.status === "error") return removed;
  }

  const added = await registerTokenWithSuprSend(client, input, {
    tenantId: newTenantId,
  });
  if (added.status === "error") {
    if (action === "move") {
      // put the token back on the tenant it was moved from
      const restored = await registerTokenWithSuprSend(client, input, {
        tenantId: fromTenantId,
      });
      if (restored.status === "error") {
        // The token is on no tenant now. Drop the cache so the next
        // registration isn't skipped as already done.
        await clearLastRegisteredToken();
      }
    }
    return added;
  }

  await saveLastRegisteredToken({
    ...cached,
    provider,
    tenantId: newTenantId,
  });
  return SUCCESS;
}
