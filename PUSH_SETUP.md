# Native push setup

Detailed, step-by-step setup for push notifications (APNs on iOS, FCM on Android) when integrating `@suprsend/expo`.

---

## iOS — APNs

### 1. Apple Developer portal

Go to [developer.apple.com/account](https://developer.apple.com/account) → **Certificates, IDs & Profiles**.

#### 1a. Enable Push Notifications on the App ID

1. Open **Identifiers**.
2. Select your App ID — the bundle identifier must match `ios.bundleIdentifier` in your [app.json](./app.json).
3. Scroll to **Capabilities**, tick **Push Notifications**.
4. Click **Save** (and **Confirm** if prompted).

If the App ID does not exist yet:

1. Click **+** → **App IDs** → **App** → **Continue**.
2. Enter a description and the bundle identifier (must match `app.json`).
3. Tick **Push Notifications** in the Capabilities list.
4. **Continue** → **Register**.

#### 1b. Create an APNs auth key (`.p8`)

This is the credential SuprSend uses to send pushes to APNs. You only need one key per Apple Developer team — it can be reused across apps.

1. Open **Keys** → click **+** (Create a key).
2. Give it a name (e.g. `suprsend-apns`).
3. Tick **Apple Push Notifications service (APNs)** → **Continue**.
4. **Register** → **Download**.
5. Save the `.p8` file somewhere secure. **Apple only lets you download it once.**
6. Note the **Key ID** shown on the confirmation page.
7. Note your **Team ID** — visible at the top right of the developer account page, under **Membership**.

#### 1c. Configure the SuprSend iOS vendor

In the SuprSend dashboard → **Vendors** → **iOS Push**:

- **Auth key file** — upload the `.p8`.
- **Key ID** — from step 1b.
- **Team ID** — from step 1b.
- **Bundle ID** — must match `ios.bundleIdentifier`.

Save.

### 2. Add the entitlement in your project

In `app.json` add the entitlement:

```json
{
  "expo": {
    "ios": {
      "bundleIdentifier": "com.yourcompany.yourapp",
      "entitlements": {
        "aps-environment": "development" // development for xcode build and production for testflight or appstore builds
      }
    },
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

### 3. Build and run app on simulator / real device

```bash
npx expo run:ios
```

---

## Android — FCM

### 1. Create / open a Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com).
2. Either create a new project or open an existing one.
3. Add an **Android app** — the package name must match `android.package` in your [app.json](./app.json).
4. Skip the SDK setup steps (Expo's config plugin handles this).
5. Download the generated `google-services.json`.

### 2. Add `google-services.json` to the project

Drop the file at the **project root**:

```
your-app/
├── app.json
├── google-services.json   ← here
├── package.json
└── ...
```

Reference it in [app.json](./app.json):

```json
{
  "expo": {
    "android": {
      "package": "com.yourcompany.yourapp",
      "googleServicesFile": "./google-services.json"
    }
  }
}
```

> Do not commit `google-services.json` if your repo is public — it embeds your Firebase project ID and API key. Add it to `.gitignore` and distribute via your secrets pipeline.

### 3. Get the FCM V1 service account credential

SuprSend uses FCM HTTP v1, which requires a service-account JSON (not the legacy server key).

1. In Firebase console → **Project settings** (gear icon) → **Service accounts** tab.
2. Select **Firebase Admin SDK**, language doesn't matter.
3. Click **Generate new private key** → **Generate key**.
4. Save the downloaded JSON file securely.

### 4. Configure the SuprSend Android vendor

In the SuprSend dashboard → **Vendors** → **Android Push (FCM)**:

- Upload the service-account JSON from step 3.
- Save.

### 5. Build and run app on emulator / real device

```bash
npx expo run:android
```

---
