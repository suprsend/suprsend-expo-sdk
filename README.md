# @suprsend/expo-sdk

SuprSend SDK for Expo and React Native — combines the headless inbox feed from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core) with native push notifications (FCM + APNs) via [`expo-notifications`](https://docs.expo.dev/versions/latest/sdk/notifications/).

## Install

```bash
npx expo install @suprsend/expo-sdk \
  expo-notifications expo-secure-store expo-application
```

## Authentication

`SuprSendExpoProvider` identifies the current user and is required by both the feed and push notification providers. Wrap your app (or the authenticated portion of it) with it once:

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

Passing `null` (or `undefined`) for `distinctId` after a user was previously identified resets the client and clears the authenticated user — use this on logout.

Inside this provider you can mount `SuprSendFeedProvider` (for the inbox feed) and/or `SuprSendPushProvider` (for push notifications) — each is independent, so use whichever your app needs.

---

# Push notifications

Native FCM + APNs push delivery via `expo-notifications`.

## Configure

For platform-specific setup (APNs credentials and entitlement on iOS, `google-services.json` and FCM credentials on Android), see [**PUSH_SETUP.md**](./PUSH_SETUP.md).

## Basic usage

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

## Handling taps and foreground notifications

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

## Unregister push

Call `unregisterPushNotification()` to remove the push token from the user in SuprSend. Usually called just before logout.

## Manual registration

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

## Push API reference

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

# Inbox feed

Headless in-app notification feed, re-exported from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core). Render with React Native primitives.

## Basic usage

Mount `SuprSendFeedProvider` inside `SuprSendExpoProvider`:

```tsx
import { SuprSendExpoProvider, SuprSendFeedProvider } from "@suprsend/expo-sdk";

export default function App() {
  return (
    <SuprSendExpoProvider {...authProps}>
      <SuprSendFeedProvider>
        <RootNavigator />
      </SuprSendFeedProvider>
    </SuprSendExpoProvider>
  );
}
```

## Reading the feed

```tsx
import { useFeedData, useFeedClient } from "@suprsend/expo-sdk";
import { FlatList, Text, Pressable } from "react-native";

function Inbox() {
  const feedData = useFeedData();
  const feedClient = useFeedClient();

  return (
    <FlatList
      data={feedData?.notifications ?? []}
      keyExtractor={(n) => n.n_id}
      renderItem={({ item }) => (
        <Pressable onPress={() => feedClient?.markAsInteracted(item.n_id)}>
          <Text>{item.message.header}</Text>
        </Pressable>
      )}
    />
  );
}
```

For the full feed API (pagination, filters, mark-as-read helpers, etc.) see the [`@suprsend/react-core` docs](https://github.com/suprsend/suprsend-react-core).
