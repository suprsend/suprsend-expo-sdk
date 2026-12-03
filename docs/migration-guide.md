# Migration guide

## Migrating to v1 from v0.0.x

v1 moves to `@suprsend/react-core` 2.x (which uses `@suprsend/web-sdk` 5.x), adds tenant scoping for multi-tenant workspaces, and adds `useSuprSendLocation()`. See the [changelog](../CHANGELOG.md#100) for the full list.

If your workspace doesn't use multiple tenants, only steps 1 and 2 apply, and your existing integration keeps working without code changes.

### 1. Update the package

```bash
npx expo install @suprsend/expo-sdk@^1.0.0
```

`@suprsend/expo-sdk` re-exports everything from `@suprsend/react-core`, so import hooks and providers from `@suprsend/expo-sdk` only. If your app also lists `@suprsend/react-core` or `@suprsend/web-sdk` as its own dependencies, upgrade them to `^2.6.0` and `^5.6.0`, or remove them. With two versions installed, hooks imported from one copy can't see the provider from the other.

### 2. Rename `PushEventApiResponse`

The response type is now named `SuprSendApiResponse`, because location calls return it too. The old name still works but is deprecated.

```ts
// v1
import type { SuprSendApiResponse } from "@suprsend/expo-sdk";
```

```ts
// v0.0.x
import type { PushEventApiResponse } from "@suprsend/expo-sdk";
```

### 3. Tenant scoping

Skip this step if your workspace doesn't use multiple tenants, i.e. if you don't pass a tenant id in the `userToken` JWT payload.

Pass `tenantId` to `SuprSendExpoProvider`. The user's events, preferences, push token and location are then scoped to that tenant.

```tsx
<SuprSendExpoProvider
  publicApiKey={process.env.SUPRSEND_PUBLIC_KEY!}
  distinctId={currentUser.id}
  userToken={currentUser.suprsendToken}
  tenantId={activeTenantId}
  pushTokenActionOnTenantChange="move"
  tenantChangeHandler={({ tenantId, response }) => {
    if (response.status === "error") {
      // tenant was not switched, the previous tenant is still active
    }
  }}
>
  <RootNavigator />
</SuprSendExpoProvider>
```

**IMPORTANT**: Whichever tenant you pass must be included in `scope.tenant_id` of the [userToken](https://docs.suprsend.com/docs/client-authentication#enhanced-security-mode-with-signed-user-token), else the server returns a scoping error.

**Switching tenants**: change the `tenantId` prop. Don't call `useSuprSendClient().changeTenant()` directly: it switches the tenant but doesn't apply `pushTokenActionOnTenantChange` to the native push token, and `tenantChangeHandler` isn't called.

**Choosing `pushTokenActionOnTenantChange`**: with the default `none`, the push token stays on the tenant it was registered under. After a switch, the new tenant can't send push to the device until the token is registered again, on the next app start or when you call `registerPushNotification()`. Use `copy` to let both tenants send push, or `move` to keep only the active tenant. See [Push token and tenants](../README.md#push-token-and-tenants).

**Existing push tokens**: tokens registered by v0.0.x have no tenant. Once you pass `tenantId`, `SuprSendPushProvider` registers the token under that tenant on the next app start, and the earlier registration without a tenant stays as it is.

**Preferences**: preferences you already fetched keep their tenant, so call `getPreferences` again after a switch. See the [react-core docs](https://github.com/suprsend/suprsend-react-core#integration).

### 4. Location (optional)

To send the user's location, use `useSuprSendLocation().setLocation()`. Don't use `useSuprSendClient().user.setLocation()`: it keeps its device id in `localStorage`, which React Native doesn't have, so it would send a different `device_id` on every call. See [Location](../README.md#location).
