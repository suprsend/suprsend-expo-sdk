import React, { useEffect, useState } from "react";
import {
  SuprSendProvider as CoreSuprSendProvider,
  useAuthenticateUser,
  type SuprSendProviderProps,
} from "@suprsend/react-core";

import {
  getLastAuthenticatedDistinctId,
  saveLastAuthenticatedDistinctId,
} from "../utils";

function PersistDistinctId(): null {
  const { authenticatedUser } = useAuthenticateUser();

  useEffect(() => {
    if (authenticatedUser) {
      saveLastAuthenticatedDistinctId(String(authenticatedUser));
    }
  }, [authenticatedUser]);

  return null;
}

export const SuprSendExpoProvider: React.FC<SuprSendProviderProps> = ({
  distinctId,
  children,
  ...rest
}) => {
  const [storedDistinctId, setStoredDistinctId] = useState<
    string | null | undefined
  >(undefined);

  useEffect(() => {
    let cancelled = false;
    getLastAuthenticatedDistinctId().then((stored) => {
      if (!cancelled) {
        setStoredDistinctId(stored);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const storageLoaded = storedDistinctId !== undefined;
  const passed = distinctId != null ? String(distinctId) : null;
  const createUser =
    storageLoaded && passed !== null && storedDistinctId !== passed;

  return (
    <CoreSuprSendProvider
      {...rest}
      distinctId={storageLoaded ? distinctId : undefined}
      createUser={createUser}
    >
      <PersistDistinctId />
      {children}
    </CoreSuprSendProvider>
  );
};
