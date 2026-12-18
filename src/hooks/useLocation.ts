import { useCallback, useMemo } from "react";
import { useSuprSendClient } from "@suprsend/react-core";

import type { LocationPayload, SuprSendLocation } from "../types";
import { getPersistedDeviceId, setUserLocation } from "../utils";

export function useSuprSendLocation(): SuprSendLocation {
  const client = useSuprSendClient();

  const setLocation = useCallback(
    async (location: LocationPayload) => {
      const deviceId = await getPersistedDeviceId();
      return setUserLocation(client, location, deviceId);
    },
    [client],
  );

  return useMemo(() => ({ setLocation }), [setLocation]);
}
