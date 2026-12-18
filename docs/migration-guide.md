# Migration guide

## Migrating to v1 from v0.0.x

v1 moves to `@suprsend/react-core` 2.x (which uses `@suprsend/web-sdk` 5.x), adds tenant scoping for multi-tenant workspaces, and adds `useSuprSendLocation()`. See the [changelog](../CHANGELOG.md#100) for the full list.

If your workspace doesn't use multiple tenants and your app doesn't use Inbox, your existing integration keeps working without code changes.

### Inbox

Inbox (`SuprSendFeedProvider`, `useFeedClient`, `useFeedData`, `useFeed`) isn't supported in v1. If your app uses it, stay on 0.0.4 until Inbox support for Expo is released.

### Tenant scoping

Skip this section if your workspace doesn't use multiple tenants, i.e. if you don't pass a tenant id in the `userToken` JWT payload.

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