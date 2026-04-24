# @suprsend/expo

SuprSend SDK for Expo and React Native — combines the headless inbox feed from [`@suprsend/react-core`](https://github.com/suprsend/suprsend-react-core) with native push notifications (FCM + APNs) via [`expo-notifications`](https://docs.expo.dev/versions/latest/sdk/notifications/).

## Install

```bash
npx expo install @suprsend/expo \
  expo-notifications expo-constants expo-secure-store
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

**iOS**: add the APNs entitlement (either via `expo-notifications` config plugin or manually). Configure an APNs key in the SuprSend dashboard under your iOS push vendor.

**Android**: drop your `google-services.json` into the project root. Configure FCM server credentials in the SuprSend dashboard under your Android push vendor.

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

The two providers share the same props and hook — swap the component and nothing else changes.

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
    [onPushNotificationTapped, navigation]
  );

  useEffect(
    () =>
      onPushNotificationReceived((notification) => {
        console.log("foreground push:", notification.request.content.title);
      }),
    [onPushNotificationReceived]
  );

  return null;
}
```

Multiple components can subscribe independently — each gets every notification, and unmounting cleanly removes handlers.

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

Disable auto-registration and call `registerPushNotification()` yourself — e.g. after an onboarding screen:

```tsx
<SuprSendNativePushProvider autoRegister={false}>
  ...
</SuprSendNativePushProvider>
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
import { useSuprSendClient, useSuprSendPushNotifications } from "@suprsend/expo";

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

## API reference

```ts
// Providers — share the same prop shape
interface SuprSendNativePushProviderProps | SuprSendExpoPushProviderProps {
  children: ReactNode;
  autoRegister?: boolean;                         // default: true
  customNotificationHandler?: (n) => NotificationBehavior | Promise<...>;
  setupAndroidNotificationChannel?: () => Promise<void>;
}

// Hook
useSuprSendPushNotifications(): {
  registerPushNotification: () => Promise<string | null>;
  unregisterPushNotification: () => Promise<void>;
  onPushNotificationReceived: (handler: (notification) => void) => () => void;
  onPushNotificationTapped:   (handler: (response) => void) => () => void;
};
```
