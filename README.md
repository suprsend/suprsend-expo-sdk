# @suprsend/expo

SuprSend SDK for Expo and React Native — combines the headless inbox feed from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core) with native push notifications (FCM + APNs) via [`expo-notifications`](https://docs.expo.dev/versions/latest/sdk/notifications/).

## Install

```bash
npx expo install @suprsend/expo \
  expo-notifications expo-secure-store
```

## Authentication

`SuprSendProvider` identifies the current user and is required by both the feed and push notification providers. Wrap your app (or the authenticated portion of it) with it once:

```tsx
import { SuprSendProvider } from "@suprsend/expo";

export default function App() {
  return (
    <SuprSendProvider
      publicApiKey={process.env.SUPRSEND_PUBLIC_KEY!}
      distinctId={currentUser.id}
      userToken={currentUser.suprsendToken}
    >
      <RootNavigator />
    </SuprSendProvider>
  );
}
```

Inside this provider you can mount `SuprSendFeedProvider` (for the inbox feed) and/or `SuprSendPushProvider` (for push notifications) — each is independent, so use whichever your app needs.

---

# Push notifications

Native FCM + APNs push delivery via `expo-notifications`.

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
    ]
  }
}
```

**iOS**: add the APNs entitlement (either via `expo-notifications` config plugin or manually). Configure an APNs key in the SuprSend dashboard under your iOS push vendor.

**Android**: drop your `google-services.json` into the project root. Configure FCM server credentials in the SuprSend dashboard under your Android push vendor.

> For a step-by-step walkthrough of the setup, see [**PUSH_SETUP.md**](./PUSH_SETUP.md).

## Basic usage

```tsx
import { SuprSendProvider, SuprSendPushProvider } from "@suprsend/expo";

export default function App() {
  return (
    <SuprSendProvider {...authProps}>
      <SuprSendPushProvider>
        <RootNavigator />
      </SuprSendPushProvider>
    </SuprSendProvider>
  );
}
```

`SuprSendPushProvider` waits for the user to be identified, then requests permission, obtains the native FCM/APNs token, and registers it with SuprSend.

## Handling taps and foreground notifications

`useSuprSendPushNotifications` returns `onPushNotificationReceived` / `onPushNotificationTapped` subscribers. Each takes a handler and returns an unsubscribe function — drop them straight into `useEffect`.

```tsx
import { useEffect } from "react";
import { useSuprSendPushNotifications } from "@suprsend/expo";
import { useNavigation } from "@react-navigation/native";

function PushListeners() {
  const navigation = useNavigation();
  const { onPushNotificationReceived, onPushNotificationTapped } =
    useSuprSendPushNotifications();

  useEffect(
    () =>
      onPushNotificationTapped((response) => {
        const data = response.notification.request.content.data;
        if (data?.deeplink) navigation.navigate(data.deeplink as string);
      }),
    [onPushNotificationTapped, navigation],
  );

  useEffect(
    () =>
      onPushNotificationReceived((notification) => {
        console.log("foreground push:", notification.request.content.title);
      }),
    [onPushNotificationReceived],
  );

  return null;
}
```

Multiple components can subscribe independently — each gets every notification, and unmounting cleanly removes handlers.

## Custom foreground behavior

By default, foreground notifications show a banner, play sound, and update the badge. Override with `customNotificationHandler`:

```tsx
<SuprSendPushProvider
  customNotificationHandler={async (notification) => {
    // Don't show in-app pushes that we're going to render in our own UI
    const data = notification.request.content.data;
    if (data?.in_app_rendered) {
      return {
        shouldShowAlert: false,
        shouldPlaySound: false,
        shouldSetBadge: true,
      };
    }
    return {
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    };
  }}
>
  ...
</SuprSendPushProvider>
```

## Manual registration

Disable auto-registration and call `registerPushNotification()` yourself — e.g. after an onboarding screen:

```tsx
<SuprSendPushProvider autoRegister={false}>...</SuprSendPushProvider>
```

```tsx
import { useSuprSendPushNotifications } from "@suprsend/expo";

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

## Logout

Unregister the token before resetting the client, otherwise SuprSend will keep sending pushes to the device:

```tsx
import {
  useSuprSendClient,
  useSuprSendPushNotifications,
} from "@suprsend/expo";

function useLogout() {
  const client = useSuprSendClient();
  const { unregisterPushNotification } = useSuprSendPushNotifications();

  return async () => {
    await unregisterPushNotification();
    await client.reset();
    // ... your app-level logout
  };
}
```

## Push API reference

```ts
interface SuprSendPushProviderProps {
  children: ReactNode;
  autoRegister?: boolean;                         // default: true
  customNotificationHandler?: (n) => NotificationBehavior | Promise<...>;
  setupAndroidNotificationChannel?: () => Promise<void>;
}

useSuprSendPushNotifications(): {
  registerPushNotification: () => Promise<string | null>;
  unregisterPushNotification: () => Promise<void>;
  onPushNotificationReceived: (handler: (notification) => void) => () => void;
  onPushNotificationTapped:   (handler: (response) => void) => () => void;
};
```

---

# Inbox feed

Headless in-app notification feed, re-exported from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core). Render with React Native primitives.

## Basic usage

Mount `SuprSendFeedProvider` inside `SuprSendProvider`:

```tsx
import { SuprSendProvider, SuprSendFeedProvider } from "@suprsend/expo";

export default function App() {
  return (
    <SuprSendProvider {...authProps}>
      <SuprSendFeedProvider>
        <RootNavigator />
      </SuprSendFeedProvider>
    </SuprSendProvider>
  );
}
```

## Reading the feed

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

For the full feed API (pagination, filters, mark-as-read helpers, etc.) see the [`@suprsend/react-core` docs](https://github.com/suprsend/suprsend-react-core).
