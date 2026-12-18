# @suprsend/expo-sdk

SuprSend SDK for Expo and React Native — native push notifications (FCM + APNs) via [`expo-notifications`](https://docs.expo.dev/versions/latest/sdk/notifications/), user location, and the preferences and user methods from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core). Inbox support is [coming soon](#inbox).

> Upgrading from 0.0.x? Follow the [migration guide](docs/migration-guide.md). See the [changelog](CHANGELOG.md) for what's new.

## Install

```bash
npx expo install @suprsend/expo-sdk \
  expo-notifications expo-secure-store expo-application
```

## SuprSendExpoProvider

`SuprSendExpoProvider` identifies the current user and is required by `SuprSendPushProvider` and the other SuprSend hooks. Wrap your app (or the authenticated portion of it) with it once:

```tsx
import { SuprSendExpoProvider } from "@suprsend/expo-sdk";

export default function App() {
  return (
    <SuprSendExpoProvider
      publicApiKey={process.env.SUPRSEND_PUBLIC_KEY!}
      distinctId={currentUser.id}
      userToken={currentUser.suprsendToken}
    >
      <RootNavigator />
    </SuprSendExpoProvider>
  );
}
```

```ts
interface SuprSendExpoProviderProps {
  publicApiKey: string;
  distinctId?: unknown;
  userToken?: string; // jwt token needed when enhanced security mode is enabled
  host?: string; // custom host url
  refreshUserToken?: (
    oldUserToken: string,
    tokenPayload: Dictionary,
  ) => Promise<string>; // called after current user token expiry, call your BE api and return new user token
  tenantId?: string; // scopes the user's events, preferences, push token and location to this tenant
  tenantChangeHandler?: ({ tenantId, response }) => void; // called with the result when a tenantId prop change switches tenant
  pushTokenActionOnTenantChange?: "none" | "copy" | "move"; // what happens to the native push token when tenantId changes, default "none"
}
```

See [client authentication](https://docs.suprsend.com/docs/client-authentication) for how to generate `userToken` on your backend.

Passing `null` (or `undefined`) for `distinctId` after a user was previously identified resets the client and clears the authenticated user — use this on logout.

### Tenant scoping

Only needed in multi-tenant workspaces. If your workspace doesn't use multiple tenants, leave `tenantId` out and nothing changes.

Pass `tenantId` to scope the identified user to a tenant. The user's events, preferences, push token and location are then recorded against that tenant:

```tsx
<SuprSendExpoProvider
  publicApiKey={process.env.SUPRSEND_PUBLIC_KEY!}
  distinctId={currentUser.id}
  userToken={currentUser.suprsendToken}
  tenantId={activeTenantId}
  tenantChangeHandler={({ tenantId, response }) => {
    if (response.status === "error") {
      // tenant was not switched, the previous tenant is still active
    }
  }}
>
  <RootNavigator />
</SuprSendExpoProvider>
```

The tenant must be included in `scope.tenant_id` of the [userToken](https://docs.suprsend.com/docs/client-authentication#enhanced-security-mode-with-signed-user-token) payload, else the server returns a scoping error. To let a user switch between tenants, put all of them in `scope.tenant_id` as an array.

To switch tenants, change the `tenantId` prop. The user stays identified, and `tenantChangeHandler` is called with the result. If the switch fails, the previous tenant stays active. Don't call `useSuprSendClient().changeTenant()` directly: it doesn't apply `pushTokenActionOnTenantChange` to the native push token, and `tenantChangeHandler` isn't called.

What happens to the device's push token on a switch is controlled by `pushTokenActionOnTenantChange`. See [Push token and tenants](#push-token-and-tenants).

After a switch, preferences you already fetched keep their tenant, so call `getPreferences` again. See the [react-core docs](https://github.com/suprsend/suprsend-react-core#integration) for details.

Mount `SuprSendPushProvider` inside this provider for push notifications.

## useSuprSendClient

This hook contains SuprSend client instance and has all the methods like, preferences, user methods etc. Read more here: https://github.com/suprsend/suprsend-react-core?tab=readme-ov-file#usesuprsendclient

# Push notifications

Native FCM + APNs push delivery via `expo-notifications`.

For platform-specific setup (APNs credentials and entitlement on iOS, `google-services.json` and FCM credentials on Android), see [**PUSH_SETUP.md**](./docs/PUSH_SETUP.md).

```tsx
import { SuprSendExpoProvider, SuprSendPushProvider } from "@suprsend/expo-sdk";

export default function App() {
  return (
    <SuprSendExpoProvider {...authProps}>
      <SuprSendPushProvider>
        <RootNavigator />
      </SuprSendPushProvider>
    </SuprSendExpoProvider>
  );
}
```

`SuprSendPushProvider` waits for the user to be identified, then requests permission, obtains the native FCM/APNs token, and registers it with SuprSend.

### Handling taps and foreground notifications

`useSuprSendPushNotifications` returns `onPushNotificationReceived` / `onPushNotificationTapped` subscribers. Each takes a handler and returns an unsubscribe function — drop them straight into `useEffect`.

```tsx
import { useEffect } from "react";
import { useSuprSendPushNotifications } from "@suprsend/expo-sdk";

function PushListeners() {
  const { onPushNotificationReceived, onPushNotificationTapped } =
    useSuprSendPushNotifications();

  useEffect(
    () =>
      onPushNotificationReceived((notification) => {
        console.log("notification delivered", notification);
      }),
    [onPushNotificationReceived],
  );

  useEffect(
    () =>
      onPushNotificationTapped((response) => {
        console.log("notification tapped", response);
      }),
    [onPushNotificationTapped],
  );

  return null;
}
```

### Unregister push

Call `unregisterPushNotification()` to remove the push token from the user in SuprSend. Usually called just before logout. In multi-tenant workspaces it removes the token from the active tenant only. See [Push token and tenants](#push-token-and-tenants).

### Manual registration

Disable auto-registration and call `registerPushNotification()` yourself — e.g. after an onboarding screen:

```tsx
<SuprSendPushProvider autoRegister={false}>...</SuprSendPushProvider>
```

```tsx
import { useSuprSendPushNotifications } from "@suprsend/expo-sdk";

function EnableNotificationsButton() {
  const { registerPushNotification } = useSuprSendPushNotifications();
  return (
    <Button
      title="Enable notifications"
      onPress={() => registerPushNotification()}
    />
  );
}
```

### Push token and tenants

Only needed in multi-tenant workspaces (see [Tenant scoping](#tenant-scoping)).

The native FCM/APNs push token is registered against the tenant that is active when it's registered. When the `tenantId` prop of `SuprSendExpoProvider` changes while the app is running, `pushTokenActionOnTenantChange` controls what happens to the token:

| Value  | Description                                                                                                     |
| ------ | --------------------------------------------------------------------------------------------------------------- |
| `none` | Default. The token stays on the tenant it was registered under. The new tenant can't send push to this device. |
| `copy` | The token is attached to the new tenant as well, so both tenants can send push to the device.                  |
| `move` | The token is detached from the tenant it was registered under and attached to the new tenant.                  |

```tsx
<SuprSendExpoProvider
  {...authProps}
  tenantId={activeTenantId}
  pushTokenActionOnTenantChange="move"
  tenantChangeHandler={({ tenantId, response }) => {
    if (response.status === "error") {
      // the token couldn't be moved, the previous tenant is still active
    }
  }}
>
  <SuprSendPushProvider>
    <RootNavigator />
  </SuprSendPushProvider>
</SuprSendExpoProvider>
```

If the token can't be copied or moved, the SDK switches back to the previous tenant (and, for `move`, puts the token back on it), and `tenantChangeHandler` receives the error. If the device has no push token, the tenant switch still succeeds and nothing is copied or moved.

When the app starts under a different tenant than the token was last registered with, `SuprSendPushProvider` registers the token under the new tenant and leaves it on the previous one, the same as a web page reload. Calling `registerPushNotification()` does the same.

`unregisterPushNotification()` removes the token from the active tenant only. Other tenants keep it: a tenant it was copied to, a tenant it stayed on with `none`, or the tenant it was registered under before the app started under a different one. Use `move` to avoid the first two.

### Push API reference

```ts
interface SuprSendPushProviderProps {
  children: ReactNode;
  autoRegister?: boolean;                         // default: true
  customNotificationHandler?: (notification: Notification) =>
    | NotificationBehavior
    | Promise<NotificationBehavior>;
  setupAndroidNotificationChannel?: () => Promise<void>;
}

useSuprSendPushNotifications(): {
  registerPushNotification: () => Promise<string | null>;
  unregisterPushNotification: () => Promise<void>;
  onPushNotificationReceived: (handler: (notification: Notification) => void) => () => void;
  onPushNotificationTapped:   (handler: (response: NotificationResponse) => void) => () => void;
};
```

---

# Location

`useSuprSendLocation().setLocation()` sends the user's location to SuprSend. It's recorded against the active tenant (the `tenantId` passed to `SuprSendExpoProvider`), or against the `default` tenant if none is set. It only needs `SuprSendExpoProvider` and an identified user; `SuprSendPushProvider` isn't required.

The SDK doesn't read the location itself. Get it with any library, for example [`expo-location`](https://docs.expo.dev/versions/latest/sdk/location/) (`npx expo install expo-location`):

```tsx
import { useEffect } from "react";
import * as Location from "expo-location";
import { useAuthenticateUser, useSuprSendLocation } from "@suprsend/expo-sdk";

function LocationTracker() {
  const { setLocation } = useSuprSendLocation();
  const { authenticatedUser } = useAuthenticateUser();

  useEffect(() => {
    // wait for SuprSendExpoProvider to identify the user
    if (!authenticatedUser) return;

    (async () => {
      const foreground = await Location.requestForegroundPermissionsAsync();
      if (foreground.status !== "granted") return;

      const background = await Location.getBackgroundPermissionsAsync();
      const position = await Location.getCurrentPositionAsync();

      const response = await setLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy_m: position.coords.accuracy ?? 0,
        recorded_at: new Date(position.timestamp).toISOString(),
        // foreground access is granted here; "always" if background is too
        permission: background.status === "granted" ? "always" : "while_using",
        // Android: "fine" or "coarse". On iOS, pass the value your app reads.
        precision: foreground.android?.accuracy,
      });

      if (response.status === "error") {
        console.error(response.error);
      }
    })();
  }, [authenticatedUser, setLocation]);

  return null;
}
```

Call `setLocation` only after the user is identified (`authenticatedUser` from `useAuthenticateUser()` is set). Before that it returns a `validation_error` response without making a request.

`lat` (-90 to 90), `lng` (-180 to 180) and `accuracy_m` (meters, 0 or more) are required. `recorded_at` is an ISO 8601 date string and defaults to the current time. `permission` can be `always`, `while_using`, `granted`, `denied`, `restricted`, `prompt` or `unknown`. Unlike browsers, Expo can tell background (`always`) and foreground-only (`while_using`) access apart, so prefer those over `granted`. Expo's own `undetermined` status isn't accepted; pass `prompt` for it. `precision` is optional: the location precision the user granted (approximate or precise). It's sent as passed, so use the value the OS reports, for example `fine` / `coarse` on Android or `fullAccuracy` / `reducedAccuracy` on iOS. Invalid values return a `validation_error` response without making a request.

Use `useSuprSendLocation()` in Expo rather than `useSuprSendClient().user.setLocation()`. The client method stores its device id in `localStorage`, which React Native doesn't have, so it would send a different `device_id` on every call. `useSuprSendLocation()` sends the same device id that push token registration uses.

```ts
useSuprSendLocation(): {
  setLocation: (location: LocationPayload) => Promise<SuprSendApiResponse>;
};

interface LocationPayload {
  lat: number;
  lng: number;
  accuracy_m: number;
  recorded_at?: string;
  permission?: "always" | "while_using" | "granted" | "denied" | "restricted" | "prompt" | "unknown"; // LocationPermission
  precision?: string; // as reported by the OS, e.g. "fine" | "coarse"
}
```

---

# Inbox

Inbox support for Expo is coming soon. It isn't supported in v1: if your app uses the inbox feed from 0.0.x, stay on 0.0.4 until it is. See the [migration guide](docs/migration-guide.md#inbox).

# Preferences

Headless hooks for reading and updating a user's notification preferences, re-exported from `@suprsend/react-core`. The API is identical — follow the [React preferences guide](https://docs.suprsend.com/docs/preference-react-sdk) to wire it up in Expo.

See a full example: [PreferenceScreen.tsx](https://github.com/suprsend/expo-example/blob/main/screens/PreferenceScreen.tsx).
