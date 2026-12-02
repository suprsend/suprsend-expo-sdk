import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  SuprSendProvider as CoreSuprSendProvider,
  useAuthenticateUser,
  useSuprSendClient,
  type ApiResponse,
  type SuprSend,
  type SuprSendProviderProps,
} from "@suprsend/react-core";

import {
  applyPushTokenActionOnTenantChange,
  buildDefaultClientUserAgent,
  getLastAuthenticatedDistinctId,
  saveLastAuthenticatedDistinctId,
} from "../utils";

type TenantChangeHandler = NonNullable<
  SuprSendProviderProps["tenantChangeHandler"]
>;

// Lives inside the core provider so it can read the client and the
// authenticated user, and hands them to SuprSendExpoProvider through refs.
function SessionSync({
  clientRef,
  activeTenantRef,
}: {
  clientRef: React.MutableRefObject<SuprSend | null>;
  activeTenantRef: React.MutableRefObject<string | null>;
}): null {
  const client = useSuprSendClient();
  const { authenticatedUser } = useAuthenticateUser();

  useLayoutEffect(() => {
    clientRef.current = client;
  }, [client, clientRef]);

  useEffect(() => {
    if (authenticatedUser) {
      saveLastAuthenticatedDistinctId(String(authenticatedUser));
      // tenant the user was identified with
      activeTenantRef.current = client.tenantId ?? null;
    }
  }, [authenticatedUser, client, activeTenantRef]);

  return null;
}

export const SuprSendExpoProvider: React.FC<SuprSendProviderProps> = ({
  distinctId,
  children,
  clientUserAgent,
  tenantChangeHandler,
  pushTokenActionOnTenantChange,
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

  const mergedClientUserAgent = useMemo(
    () => ({ ...buildDefaultClientUserAgent(), ...(clientUserAgent ?? {}) }),
    [clientUserAgent],
  );

  const clientRef = useRef<SuprSend | null>(null);
  const activeTenantRef = useRef<string | null>(null);
  const distinctIdRef = useRef<string | null>(passed);
  const actionRef = useRef(pushTokenActionOnTenantChange);
  const userHandlerRef = useRef(tenantChangeHandler);

  // The core provider calls tenantChangeHandler after its changeTenant()
  // promise resolves, so these are up to date by then.
  useLayoutEffect(() => {
    distinctIdRef.current = passed;
    actionRef.current = pushTokenActionOnTenantChange;
    userHandlerRef.current = tenantChangeHandler;
  }, [passed, pushTokenActionOnTenantChange, tenantChangeHandler]);

  // web-sdk applies pushTokenActionOnTenantChange to webpush only. Apply it to
  // the native push token here, with the same semantics as changeTenant().
  const handleTenantChange = useCallback<TenantChangeHandler>(
    async ({ tenantId: nextTenantId, response }) => {
      const client = clientRef.current;
      const action = actionRef.current ?? "none";
      const nextTenant = nextTenantId ?? null;
      let result: ApiResponse = response;

      // Skip when the user logs out or changes in the same render.
      const sameUser =
        client !== null &&
        distinctIdRef.current !== null &&
        distinctIdRef.current === String(client.distinctId);

      if (
        String(response.status) === "success" &&
        sameUser &&
        (action === "copy" || action === "move")
      ) {
        const pushResult = await applyPushTokenActionOnTenantChange(client, {
          action,
          newTenantId: nextTenant,
        });
        if (pushResult.status === "error") {
          // Same as web-sdk: keep the previous tenant when the push token
          // can't be attached to the new one.
          await client.changeTenant(activeTenantRef.current);
          result = pushResult as ApiResponse;
        }
      }

      if (String(result.status) === "success") {
        activeTenantRef.current = nextTenant;
      }
      userHandlerRef.current?.({ tenantId: nextTenantId, response: result });
    },
    [],
  );

  return (
    <CoreSuprSendProvider
      {...rest}
      distinctId={storageLoaded ? distinctId : undefined}
      createUser={createUser}
      clientUserAgent={mergedClientUserAgent}
      pushTokenActionOnTenantChange={pushTokenActionOnTenantChange}
      tenantChangeHandler={handleTenantChange}
    >
      <SessionSync clientRef={clientRef} activeTenantRef={activeTenantRef} />
      {children}
    </CoreSuprSendProvider>
  );
};
