# Smartbook iOS native / SwiftUI sample

AuthenticationServices, CryptoKit and Keychain with a server SDK backend.

This is a standalone repository-ready sample. Its backend installs **@smartbook/auth** and **@smartbook/smarteepay** from npm. Browser/native code contains no app secret. Repository: [ios-native-sample](https://github.com/smartbook-social/ios-native-sample). The default development branch is `develop`.

## Prerequisites

Node.js 22+ (24 recommended for this workspace), a Smartbook developer account with real SmartARC verification and mandatory 2FA, and two separate **sandbox** apps: a Sign in with Smartbook app with openid/profile scopes and a SmarteePay app with payments:create/payments:read scopes. Add reporting scopes only if your integration needs them. See [platform instructions](docs/PLATFORM.md) for framework/native tools.

## Install and configure

```sh
npm install
cp .env.example .env
# Edit .env with your separate auth and SmarteePay app IDs/secrets, exact public origin and a random SESSION_SECRET.
```

The SDK source is available in [sdk-auth](https://github.com/mjaytech/sdk-auth/tree/develop) and [sdk-smarteepay](https://github.com/mjaytech/sdk-smarteepay/tree/develop). Clone each repository at `develop` and run `npm pack` to generate its tarball. The two SDKs are release candidates and have not been published yet. Before publication, install the packed tarballs instead of the first command:

```sh
npm install --no-save --package-lock=false /absolute/path/dist/smartbook-auth-0.1.0.tgz /absolute/path/dist/smartbook-smarteepay-0.1.0.tgz
```

Register your `.env` PUBLIC_ORIGIN followed by `/callback` as an exact redirect URL in the developer portal. For live apps, HTTPS is mandatory and the receiving-wallet owner must approve wallet registration and any reporting scopes. For local sandbox loopback only, ALLOW_INSECURE_LOCALHOST may be true. Do not commit `.env`.

## Run

```sh
# Install XcodeGen using your approved development tooling, then:
xcodegen generate
open SmartbookNativeSample.xcodeproj
# Set backendURL in Sources/SmartbookSampleApp.swift to your HTTPS backend.
# Start that configured backend separately:
npm start
```

The SwiftUI app opens ASWebAuthenticationSession for login. CryptoKit computes the device S256 challenge; SecRandomCopyBytes supplies verifier entropy. Keychain stores the session and pending flow using kSecAttrAccessibleWhenUnlockedThisDeviceOnly. The callback scheme, host, path and handoff ID are checked before session redemption. No app secret is included in the iOS target.

Set MOBILE_RETURN_URI=smartbook-ios-native-sample://auth/complete on the backend. project.yml targets iOS 16+ and generates a native Xcode project with XcodeGen; configure your signing team and bundle ID in Xcode. Info.plist registers only the sample callback scheme and Smartbook query scheme; no arbitrary ATS exception is added. For release, configure owned Universal Links, associated domains and apple-app-site-association, then test real devices, biometric/Keychain policy, cold starts, cancellation and reinstallation behavior. Swift type-checking is useful but does not replace an installed-app test.

## Check the integration

1. Start the backend and open the frontend/native app.
2. Choose Login with Smartbook, enter your account email and approve the app-specific SmartARC in Smartbook.
3. Create the fixed LKR 10.00 demo checkout. Sandbox mode does not move real money; simulate an outcome from the developer console/API playground or scan the sandbox SmartARC through Smartbook → Settings → Developer → Sandbox Pay.
4. Refresh payment status. For live mode, the customer reviews and approves the payment in Smartbook; fulfill only after authenticated succeeded status.
5. Test duplicate submissions, cancelled/expired login, wrong return URI, missing scopes and expired sessions.

`npm test` exercises the dependency-free backend store. It does not certify device behavior or a hosted live transfer. [Production acceptance](docs/PRODUCTION.md) lists the required build/device/hosted checks.

## Documentation

- [Configuration reference](docs/CONFIGURATION.md)
- [Platform setup and build](docs/PLATFORM.md)
- [Architecture, security and production deployment](docs/PRODUCTION.md)
- [Backend API contract](docs/API.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [SDK/API reference](docs/DEVELOPER_GUIDE.md)
- [Security policy](SECURITY.md)

The backend's one-order-per-session demo must be replaced by your durable, authorized order model before a commerce launch. Session state must use production Redis. App signing and Universal Links/App Links are configured by the repository owner.

## Integration diagram

```mermaid
sequenceDiagram
  participant A0 as Your app
  participant A1 as Your backend
  participant A2 as Smartbook
  participant A3 as User
  A0->>A1: Begin sign-in
  A1->>A2: Redirect with state + PKCE
  A2->>A3: Choose optional shared fields
  A3->>A2: Approve in Smartbook
  A2->>A1: Return one-use code
  A1->>A2: Exchange code and read userinfo
  A1->>A0: Create your session
```


Sign-in is free. SmarteePay costs 3% per transaction, deducted from the recipient. The optional user-selected identity claims are name, email and verified status; avatar is always shared.

## Server-only wallet reporting

After requesting and obtaining the receiving owner's balance/history permissions:

```sh
npm run wallet:report
npm run wallet:report -- all
```

The second command additionally requires wallet:transactions:all. This CLI is for the merchant/backend operator; do not expose these reports to arbitrary signed-in customers. Protect any stored financial exports with your own access/retention policy. Sandbox credentials return only mock-wallet data.

After installing the npm packages, run `npm run test:integration` for the sample backend. It uses a local synthetic provider fixture to test SDK imports, PKCE/state, CSRF, server-owned prices, idempotency and mobile handoff. It does not substitute for a real Smartbook phone/hosted checkout test.

## Separate product apps and payment scanning

Create two applications in the console: **Sign in with Smartbook** for identity, and **SmarteePay** for checkout and optional wallet reporting. Use the same sandbox/live mode for both in this sample. Configure `SMARTBOOK_AUTH_APP_ID` / `SMARTBOOK_AUTH_APP_SECRET` and `SMARTEEPAY_APP_ID` / `SMARTEEPAY_APP_SECRET` separately on the backend. Auth apps do not need a receiving wallet or payment permissions. Register the callback only on the auth app.

For a live checkout, display the returned `qr_data_url` without modifying the SmartARC image. The payer opens **Smartbook → left drawer → SmarteePay → Scan SmartARC code**, scans, reviews the merchant and amount, and explicitly approves. Confirm success through your backend before fulfillment. Sandbox payments use isolated mock wallets and console simulations; scanning must never debit a real wallet for a sandbox payment.
