import type { LocationPermission, SuprSend } from "@suprsend/react-core";

import type { LocationPayload, SuprSendApiResponse } from "../types";
import { uuidv4 } from ".";

const LOCATION_PERMISSIONS: LocationPermission[] = [
  "always",
  "while_using",
  "granted",
  "denied",
  "restricted",
  "prompt",
  "unknown",
];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function validationError(message: string): SuprSendApiResponse {
  return { status: "error", error: { type: "validation_error", message } };
}

// Mirrors web-sdk's user.setLocation(), but sends the device id persisted by
// this SDK. web-sdk keeps its device id in localStorage, which React Native
// doesn't have, so it would send a new random id on every call.
export async function setUserLocation(
  client: SuprSend,
  location: LocationPayload,
  deviceId: string,
): Promise<SuprSendApiResponse> {
  if (!client.isIdentified()) {
    return validationError(
      "User is not identified. Call identify() before setting location.",
    );
  }

  if (!location || typeof location !== "object") {
    return validationError("provided location is invalid, must be an object");
  }

  const { lat, lng, accuracy_m, recorded_at, permission, precision } =
    location;

  if (!isFiniteNumber(lat) || lat < -90 || lat > 90) {
    return validationError("lat must be a number between -90 and 90");
  }

  if (!isFiniteNumber(lng) || lng < -180 || lng > 180) {
    return validationError("lng must be a number between -180 and 180");
  }

  if (!isFiniteNumber(accuracy_m) || accuracy_m < 0) {
    return validationError(
      "accuracy_m must be a number greater than or equal to 0",
    );
  }

  let recordedAt: string;
  if (recorded_at === undefined) {
    recordedAt = new Date().toISOString();
  } else if (
    typeof recorded_at === "string" &&
    !isNaN(Date.parse(recorded_at))
  ) {
    recordedAt = new Date(recorded_at).toISOString();
  } else {
    return validationError("recorded_at must be a valid ISO 8601 date string");
  }

  if (permission !== undefined && !LOCATION_PERMISSIONS.includes(permission)) {
    return validationError(
      "permission must be one of 'always', 'while_using', 'granted', 'denied', 'restricted', 'prompt' or 'unknown'",
    );
  }

  if (
    precision !== undefined &&
    (typeof precision !== "string" || precision.trim() === "")
  ) {
    return validationError("precision must be a non-empty string");
  }

  const payload: Record<string, unknown> = {
    lat,
    lng,
    accuracy_m,
    recorded_at: recordedAt,
    device_id: deviceId,
    $insert_id: uuidv4(),
    $time: Date.now(),
  };

  if (permission !== undefined) {
    payload.permission = permission;
  }

  if (precision !== undefined) {
    payload.precision = precision;
  }

  const distinctId = encodeURIComponent(String(client.distinctId));
  // tenant_id goes in the query string, and only when a tenant is set
  const tenantId = client.tenantId;
  const query = tenantId ? `?tenant_id=${encodeURIComponent(tenantId)}` : "";

  return client.client().request({
    type: "post",
    url: `${client.host}/v1/user/${distinctId}/location${query}`,
    payload,
  }) as Promise<SuprSendApiResponse>;
}
