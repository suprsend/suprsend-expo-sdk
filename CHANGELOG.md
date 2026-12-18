# Changelog

## 1.0.0

Upgrading from 0.0.x? Follow the [migration guide](docs/migration-guide.md#migrating-to-v1-from-v00x).

### Added

- Tenant scoping for multi-tenant workspaces. No changes are needed if your workspace doesn't use multiple tenants. [Read more](README.md#tenant-scoping).
  - `SuprSendExpoProvider` now accepts a `tenantId` prop that scopes the identified user's events, preferences, push token and location to that tenant. Its value must match `scope.tenant_id` in the `userToken` payload, else it raises a scoping error. Changing the prop switches the active tenant.
  - `SuprSendExpoProvider` now accepts a `pushTokenActionOnTenantChange` prop (`'none' | 'copy' | 'move'`, defaults to `'none'`). It controls what happens to the native FCM/APNs push token when the `tenantId` prop changes: `copy` attaches it to the new tenant as well, `move` detaches it from the previous tenant and attaches it to the new one. If the token can't be copied or moved, the previous tenant stays active. If the device has no push token, the tenant switch still succeeds. [Read more](README.md#push-token-and-tenants).
  - `SuprSendExpoProvider` now accepts a `tenantChangeHandler` callback, invoked with the result whenever a `tenantId` prop change switches the active tenant, including push token errors. Use it to detect a failed switch.
- `useSuprSendLocation()` hook. `setLocation({ lat, lng, accuracy_m, recorded_at?, permission?, precision? })` sends the user's location for the active tenant (or the `default` tenant if none is set). `permission` can be `always`, `while_using`, `granted`, `denied`, `restricted`, `prompt` or `unknown`. It uses the same device id as push token registration. Invalid values return a `validation_error` response without making a request. [Read more](README.md#location).
- New exported types `SuprSendApiResponse` and `SuprSendLocation`. `LocationPermission` is re-exported from `@suprsend/react-core`. `LocationPayload` extends the react-core type with an optional `precision` string (the location precision the user granted, sent as passed).

### Changed

- Upgraded `@suprsend/react-core` dependency from `^1.2.2` to `^2.6.1`, which upgrades `@suprsend/web-sdk` to `^5.6.1` and adds tenant scoping and `user.setLocation()` ([react-core changelog](https://github.com/suprsend/suprsend-react-core/blob/main/CHANGELOG.md)). Everything this package re-exports from react-core now comes from 2.x.
- The push token is now registered against the active tenant. When the app starts under a different tenant than the token was last registered with, it's registered under the new tenant and stays on the previous one.

### Removed

- **Breaking:** Inbox (`SuprSendFeedProvider`, `useFeedClient`, `useFeedData`, `useFeed`) isn't supported in v1. If your app uses it, stay on 0.0.4 until Inbox support for Expo is released. [Read more](docs/migration-guide.md#inbox).

### Deprecated

- `PushEventApiResponse` type. Use `SuprSendApiResponse` instead. The old name still works.

### Notes

- `unregisterPushNotification()` removes the push token from the active tenant only.
- Use `useSuprSendLocation()` rather than `useSuprSendClient().user.setLocation()`. The client method keeps its device id in `localStorage`, which React Native doesn't have, so it would send a different `device_id` on every call.

[1.0.0]: https://github.com/suprsend/suprsend-expo-sdk/compare/v0.0.4...v1.0.0
