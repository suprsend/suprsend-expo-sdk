# @suprsend/expo

SuprSend SDK for Expo and React Native — combines the headless inbox feed from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core) with native push notifications (FCM + APNs) via [`expo-notifications`](https://docs.expo.dev/versions/latest/sdk/notifications/).

Structured around three providers: one for auth, one for the feed, one for push. The push provider comes in two variants — pick the one that matches your SuprSend vendor configuration.

## What you get

- Everything from `@suprsend/react-core` re-exported (`SuprSendProvider`, `SuprSendFeedProvider`, `useSuprSendClient`, `useFeedData`, etc.)
- Two push providers — `SuprSendNativePushProvider` (FCM + APNs, recommended) and `SuprSendExpoPushProvider` (Expo push service)
- Three focused hooks — `useSuprSendPushStatus`, `useSuprSendPushActions`, `useSuprSendNotification`
- Persistent device ID via `expo-secure-store` (fixes the web-sdk's in-memory-only device ID on RN)
- Graceful degradation on Android Expo Go (SDK 53+): the inbox feed keeps working, push logs a warning instead of crashing

## Install

```bash
npx expo install @suprsend/expo @suprsend/react-core @suprsend/web-sdk \
  expo-notifications expo-device expo-constants expo-secure-store
```

## Configure

**`app.json` / `app.config.js`**

```json
{
  "expo": {
    "plugins": [
      [
        "expo-notifications",
        {
          "icon": "./assets/notification-icon.png",
          "color": "#ffffff"
        }
      ]
    ],
    "extra": {
      "eas": {
        "projectId": "your-eas-project-id"
      }
    }
  }
}
```

Get your EAS project ID via `eas init` if you don't have one — `getExpoPushTokenAsync` requires it.

**iOS**: add the APNs entitlement (either via `expo-notifications` config plugin or manually). Configure an APNs key in the SuprSend dashboard under your iOS push vendor.

**Android**: drop your `google-services.json` into the project root. Configure FCM server credentials in the SuprSend dashboard under your Android push vendor.

Push does not work in simulators/emulators — use a physical device.

## Basic usage

```tsx
import {
  SuprSendProvider,
  SuprSendFeedProvider,
  SuprSendNativePushProvider,
} from "@suprsend/expo";

export default function App() {
  return (
    <SuprSendProvider
      publicApiKey={process.env.EXPO_PUBLIC_SUPRSEND_KEY!}
      distinctId={currentUser.id}
      userToken={currentUser.suprsendToken}
    >
      <SuprSendFeedProvider>
        <SuprSendNativePushProvider>
          <RootNavigator />
        </SuprSendNativePushProvider>
      </SuprSendFeedProvider>
    </SuprSendProvider>
  );
}
```

That's the whole integration. `SuprSendNativePushProvider` waits for the user to be identified, then requests permission, obtains the token, and registers it with SuprSend.

## Choosing a provider

- **`SuprSendNativePushProvider`** — registers the raw FCM/APNs token, delivered directly by the vendor. Matches SuprSend's native Android/iOS SDKs. Use this for production.
- **`SuprSendExpoPushProvider`** — registers an Expo push token, delivered via Expo's push service. Only use this if your SuprSend workspace has the matching Expo push vendor configured.

The two providers share all other props and all three hooks — swap the component and nothing else changes.

## Reading the feed (headless)

Same API as `@suprsend/react-core` — just render with RN primitives:

```tsx
import { useFeedData, useFeedClient } from "@suprsend/expo";
import { FlatList, Text, Pressable } from "react-native";

function Inbox() {
  const feedData = useFeedData();
  const feedClient = useFeedClient();

  return (
    <FlatList
      data={feedData?.notifications ?? []}
      keyExtractor={(n) => n.n_id}
      renderItem={({ item }) => (
        <Pressable onPress={() => feedClient?.markClicked(item.n_id)}>
          <Text>{item.message.header}</Text>
        </Pressable>
      )}
    />
  );
}
```

## Handling taps and foreground notifications

`useSuprSendNotification` is declarative — pass handlers, the hook manages subscription/cleanup for you:

```tsx
import { useSuprSendNotification } from "@suprsend/expo";
import { useNavigation } from "@react-navigation/native";

function PushListeners() {
  const navigation = useNavigation();

  useSuprSendNotification({
    onTapped: (response) => {
      const data = response.notification.request.content.data;
      if (data?.deeplink) navigation.navigate(data.deeplink as string);
    },
    onReceived: (notification) => {
      console.log("foreground push:", notification.request.content.title);
    },
  });

  return null;
}
```

Multiple components can call `useSuprSendNotification` independently — each gets every notification, and unmounting a component cleanly removes its handlers.

## Reading registration state

`useSuprSendPushStatus` returns the live snapshot:

```tsx
import { useSuprSendPushStatus } from "@suprsend/expo";

function PushDiagnostics() {
  const { status, token, tokenProvider, error } = useSuprSendPushStatus();
  if (status === "registering") return <Spinner />;
  if (status === "error") return <Text>Push failed: {error?.message}</Text>;
  if (status === "registered") return <Text>Registered ({tokenProvider})</Text>;
  return null;
}
```

Status values: `"idle" | "registering" | "registered" | "error"`.

## Custom foreground behavior

By default, foreground notifications show a banner, play sound, and update the badge. Override with `customNotificationHandler`:

```tsx
<SuprSendNativePushProvider
  customNotificationHandler={async (notification) => {
    // Don't show in-app pushes that we're going to render in our own UI
    const data = notification.request.content.data;
    if (data?.in_app_rendered) {
      return { shouldShowAlert: false, shouldPlaySound: false, shouldSetBadge: true };
    }
    return { shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: true };
  }}
>
  ...
</SuprSendNativePushProvider>
```

## Manual registration

Disable auto-registration and call `register()` yourself — e.g. after an onboarding screen:

```tsx
<SuprSendNativePushProvider autoRegister={false}>
  ...
</SuprSendNativePushProvider>
```

```tsx
import { useSuprSendPushActions, useSuprSendPushStatus } from "@suprsend/expo";

function EnableNotificationsButton() {
  const { register } = useSuprSendPushActions();
  const { token, status } = useSuprSendPushStatus();
  return (
    <Button
      title={token ? "Notifications enabled ✓" : "Enable notifications"}
      onPress={() => register()}
      disabled={!!token || status === "registering"}
    />
  );
}
```

## Logout

Unregister the token before resetting the client, otherwise SuprSend will keep sending pushes to the device:

```tsx
import { useSuprSendClient, useSuprSendPushActions } from "@suprsend/expo";

function useLogout() {
  const client = useSuprSendClient();
  const { unregister } = useSuprSendPushActions();

  return async () => {
    await unregister();
    await client.reset();
    // ... your app-level logout
  };
}
```

## API reference

```ts
// Providers — share the same prop shape
interface SuprSendNativePushProviderProps | SuprSendExpoPushProviderProps {
  children: ReactNode;
  autoRegister?: boolean;                         // default: true
  customNotificationHandler?: (n) => NotificationBehavior | Promise<...>;
  setupAndroidNotificationChannel?: () => Promise<void>;
  trackEngagement?: boolean;                      // default: true
}

// Hooks
useSuprSendPushStatus(): {
  token: string | null;
  tokenProvider: "apns" | "fcm" | "expo" | null;
  deviceId: string | null;
  status: "idle" | "registering" | "registered" | "error";
  error: Error | null;
};

useSuprSendPushActions(): {
  register: () => Promise<string | null>;
  unregister: () => Promise<void>;
};

useSuprSendNotification({
  onReceived?: (notification) => void;
  onTapped?:   (response) => void;
}): void;
```

## ⚠ Before going to production

Two implementation choices to verify against your SuprSend workspace — the web SDK's public source only confirms the web push channel shape, so these were inferred:

1. **Engagement event names.** This SDK fires `$notification_delivered` and `$notification_clicked` via `client.track()` when a SuprSend push is received or tapped in the foreground. If SuprSend has canonical event names for push engagement (shown in your dashboard's message analytics), use those instead by passing `trackEngagement={false}` and calling `client.track()` yourself inside `useSuprSendNotification`.

2. **Expo push channel key.** For `SuprSendExpoPushProvider`, the token is registered under the user-channel key `$expo_push` with `$id_provider: "expo"`. The `$iospush` / `$androidpush` / `$id_provider: "fcm" | "apns"` keys used by `SuprSendNativePushProvider` are confirmed against `@suprsend/web-sdk` and SuprSend's native SDK docs. If you need a different Expo key, prefer `SuprSendNativePushProvider` or modify `registerToken.ts`.

## Related

- [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core) — the base this wraps
- [`@suprsend/web-sdk`](https://github.com/suprsend/suprsend-web-sdk) — underlying client
- [SuprSend docs](https://docs.suprsend.com/)
- [Expo notifications docs](https://docs.expo.dev/versions/latest/sdk/notifications/)
