# iOS native: clone to running integration

This guide starts from a clean clone of [`ios-native-sample`](https://github.com/smartbook-social/ios-native-sample/tree/develop). Commands use a POSIX terminal (macOS/Linux or Git Bash); replace example domains and credential placeholders with your own values. The sample uses the hosted Smartbook service, so you do not need to run Smartbook services on your computer.

## 1. Check prerequisites

- Git and Node.js 22+ with npm; Node 24 is recommended. Check `git --version`, `node --version`, and `npm --version`.
- macOS, Xcode with the iOS platform/Simulator installed, and XcodeGen. The app targets iOS 16+. Select a signing team for a physical device.
- A general Smartbook account, the Smartbook phone app, and a developer account at [Developer Console](https://developers-console.smartbook.social). Complete real SmartARC approval and the console's separate Smartbook Authenticator enrollment (SHA1, six digits, 30 seconds).
- An HTTPS backend origin reachable from the device and its system browser. Prepare your own TLS reverse proxy or HTTPS tunnel to the local Node listener on port 3001. Replace every `.example` URL below; it is not a working endpoint.

## 2. Clone the sample

```sh
git clone --branch develop --single-branch https://github.com/smartbook-social/ios-native-sample.git
cd ios-native-sample
```

Keep this directory open in your editor. Subsequent sample commands run here unless a `cd` is shown. Start only one sample at a time with the default ports, or deliberately change its port/proxy settings.

## 3. Install the two SDKs and sample dependencies

Install the published SDKs and the sample's other dependencies directly from npm. Run in the sample directory:

```sh
npm install
npm ls @smartbook/auth @smartbook/smarteepay
# Expected SDK versions: 0.1.1
```

The sample's package.json pins `@smartbook/auth` and `@smartbook/smarteepay` to version 0.1.1. No tarballs or SDK source clones are needed. `npm install` generates a lockfile; commit and review a registry-backed lockfile before switching deployment/CI to `npm ci`. No app secrets are needed for installation.

### Optional: testing SDK source changes

Only use this path if you are modifying the SDKs themselves. Normal sample setup uses `npm install` above. You can build local tarballs from the SDK `develop` branches:

```sh
# Starting in ios-native-sample:
cd ..
git clone --branch develop --single-branch https://github.com/smartbook-lab/sdk-auth.git
git clone --branch develop --single-branch https://github.com/smartbook-lab/sdk-smarteepay.git
cd sdk-auth
npm ci
npm pack --pack-destination ..
cd ../sdk-smarteepay
npm ci
npm pack --pack-destination ..
cd ../ios-native-sample
npm install --no-save --package-lock=false ../smartbook-auth-0.1.1.tgz ../smartbook-smarteepay-0.1.1.tgz
npm ls @smartbook/auth @smartbook/smarteepay
```

Keep local tarball paths out of a published sample lockfile. Return to registry versions for a normal deployment.

## 4. Create two sandbox apps in the console

1. Open the console and choose **Create a new Smartbook project**.
2. Create a **Sign in with Smartbook** app in **Sandbox** mode. Request `openid` and `profile` (name); add `email` / `verified` only if needed. Avatar is always shared; the user chooses the optional fields.
3. Register **`https://your-sample-backend.example/callback`** as an exact auth redirect. Replace the example host with the actual device-reachable HTTPS backend host.
4. Save that app's ID and one-time secret into `SMARTBOOK_AUTH_APP_ID` and `SMARTBOOK_AUTH_APP_SECRET`.
5. Create a separate **Pay with SmarteePay** app, also in **Sandbox**, with `payments:create` and `payments:read`. Save its different ID/secret into `SMARTEEPAY_APP_ID` and `SMARTEEPAY_APP_SECRET`. This app does not need an auth callback.
6. For optional reporting, enable `wallet:balance` and/or `wallet:transactions` on the payment app. Full history also needs `wallet:transactions:all`. Live reporting additionally needs the receiving-wallet owner's consent.

Sandbox belongs to your app's integration mode; it is available through the production-hosted developer console. It does not require access to Smartbook's internal development environment. Sandbox apps get isolated mock wallets; do not register or debit a real receiving wallet for a sandbox test.

## 5. Create and edit `.env`

```sh
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated random value into `SESSION_SECRET` in your local `.env`. Replace all four credential placeholders with the two console apps' values. Never paste real secrets into GitHub issues, screenshots, frontend variables or the documentation. `.env` is ignored by Git; `.env.example` contains placeholders only.

The complete starting configuration for this sample is:

```dotenv
# Node backend only. Copy to .env and replace every REPLACE placeholder.
# Use separate Sign in with Smartbook and SmarteePay apps, both in sandbox mode.
NODE_ENV=development
PORT=3001
BIND_HOST=127.0.0.1
# Replace with the HTTPS backend reachable by the phone; never use phone localhost.
PUBLIC_ORIGIN=https://your-sample-backend.example
# App integration mode is independent of the hosted Smartbook deployment.
SMARTBOOK_MODE=sandbox
SMARTBOOK_AUTH_APP_ID=sb_sandbox_REPLACE_WITH_AUTH_APP_ID
SMARTBOOK_AUTH_APP_SECRET=sb_sandbox_secret_REPLACE_WITH_AUTH_SECRET
SMARTEEPAY_APP_ID=sb_sandbox_REPLACE_WITH_SMARTEEPAY_APP_ID
SMARTEEPAY_APP_SECRET=sb_sandbox_secret_REPLACE_WITH_SMARTEEPAY_SECRET
# Hosted Smartbook service; do not point these at your sample frontend.
SMARTBOOK_API_URL=https://developers.smartbook.social
SMARTBOOK_PORTAL_URL=https://developers.smartbook.social
# Native clients require HTTPS.
ALLOW_INSECURE_LOCALHOST=false
# Generate with: node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS
# Optional for a single local development process; required when NODE_ENV=production.
# REDIS_URL=rediss://user:password@your-redis-host.example:6379
REDIS_PREFIX=smartbook-ios-native-sample:
# Native handoff destination, distinct from the auth app's HTTPS /callback.
MOBILE_RETURN_URI=smartbook-ios-native-sample://auth/complete
```

Replace PUBLIC_ORIGIN (and EXPO_PUBLIC_BACKEND_URL for Expo) with the actual HTTPS URL. Ensure its /callback is registered on the auth app. The phone cannot reach your computer through its own localhost. Your HTTPS proxy must forward /health, /api/*, /login, /callback and /mobile/* to the Node backend without changing the external host/origin.

`SMARTBOOK_API_URL` and `SMARTBOOK_PORTAL_URL` refer to **Smartbook**, not this sample. Keep them at `https://developers.smartbook.social` for the hosted service. `SMARTBOOK_MODE=sandbox` controls mock payments independently. `ALLOW_INSECURE_LOCALHOST` permits sandbox loopback HTTP only; it does not allow plain HTTP to a LAN IP, a real phone, or live APIs.

For one local development process, leave `REDIS_URL` commented out: sessions are in memory and restart/sign-out clears the flow. For a hosted deployment or multiple processes, use `NODE_ENV=production`, HTTPS, `ALLOW_INSECURE_LOCALHOST=false`, and authenticated Redis (`REDIS_URL`), preferably TLS (`rediss://`). Keep a distinct `REDIS_PREFIX` per sample/deployment. See the [full variable reference](CONFIGURATION.md).

## 6. Start the backend and client

Run each terminal in the sample directory. Node's `--env-file=.env` reads the backend configuration; restart the backend after editing it.

```sh
# Install XcodeGen if needed (macOS/Homebrew):
brew install xcodegen
xcodegen generate
open SmartbookNativeSample.xcodeproj
# Start the configured backend in another terminal:
npm start
```

Before running Xcode, replace `https://YOUR-SAMPLE-BACKEND.example` in `Sources/SmartbookSampleApp.swift` (`backendURL`) with the exact HTTPS `PUBLIC_ORIGIN`. Keep `MOBILE_RETURN_URI=smartbook-ios-native-sample://auth/complete`; `Info.plist` registers the corresponding scheme. Select the SmartbookNativeSample scheme and a simulator/device, then Product → Run. For a physical device, set your signing team and a unique bundle identifier. App secrets do not belong in Swift, Info.plist or Xcode build settings.

## 7. Check readiness and complete the flow

In another terminal, check the backend directly:

```sh
curl http://127.0.0.1:3001/health
# Expected JSON: {"status":"ok","mode":"sandbox"}
npm test
npm run test:integration
```

Also request https://YOUR-REAL-BACKEND-HOST/health from a browser on the phone. It must return the same JSON using a trusted TLS certificate.

`npm test` checks the one-use store. `test:integration` uses a synthetic local provider to check SDK imports, state/PKCE, CSRF, server-owned prices, separate auth/payment credentials, retries and device handoff. It does not send a real payment or replace device testing.

1. Select **Login with Smartbook**. Approve the app-specific sign-in in Smartbook. Returning to the sample should display your identity; signing in as an end user does not register that user as a developer.
2. Select **Pay LKR 10.00 with SmarteePay**. The backend creates a server-priced sandbox order (1000 minor units).
3. In the developer console/API playground, simulate the outcome, or scan the returned SmartARC through **Smartbook → Settings → Developer → Sandbox Pay** as a developer with access to the payment project. Use mock funds only. If the Developer menu is hidden in a supported Smartbook build, open Settings and tap the company name ten times within two seconds to toggle developer mode. This only exposes developer tools; registering as a developer or accepting a project invitation is still required for project access.
4. Refresh the payment status. A successful sandbox checkout shows `succeeded`, `mode: sandbox`, and `mock: true`. The 3% fee is deducted from the recipient: 30 minor units fee, 970 net for this order.
5. Retry checkout in the same session: the sample preserves the same order/idempotency key. Sign out and sign in again for a separate demo order. Treat only an authenticated backend `succeeded` response as payment success.

## 8. Build and production handoff

See [PLATFORM.md](PLATFORM.md) for the target build commands and [PRODUCTION.md](PRODUCTION.md) for deployment and acceptance. Test an installed app on a real device, including cancellation, cold start and return from Smartbook. Keep API/auth routes under the same public origin as the web client. A development proxy is not production ingress configuration.

To test live payments, create a **new pair of live apps**, use their separate `sb_live_` credentials, register the HTTPS auth callback, and have the payment receiving-wallet owner approve the app. The owner may be different from the developer. Change `SMARTBOOK_MODE=live`, use HTTPS everywhere and set `ALLOW_INSECURE_LOCALHOST=false`. The payer scans live payment SmartARC through **Smartbook → left drawer → SmarteePay**, not Sandbox Pay. No test here automatically switches to live or moves real funds.

## If something fails

- **npm 404 for SDKs:** verify `npm config get registry` is `https://registry.npmjs.org/`, check for an @smartbook scope override or a stale registry mirror, and retry `npm view @smartbook/auth@0.1.1 version`. Both SDKs are public.
- **Backend exits immediately:** replace every REPLACE value, generate a 32+ character SESSION_SECRET, keep app modes consistent, and check `npm ls` for both SDKs. With production mode, configure Redis.
- **Cannot connect / port in use:** confirm the backend is running on 3001; Next/Nuxt use 3000 and Vite uses 5173. Stop the other sample or local developer console (which may also use 3001), or update both the port and proxy. Do not point Smartbook URLs at these ports.
- **Redirect/state/CSRF error:** check PUBLIC_ORIGIN and the exact registered /callback. Keep the same hostname and browser profile. Restart login after a failed/expired flow; do not reuse an authorization code. Shared instances require Redis.
- **Phone cannot log in or resume:** test the HTTPS /health endpoint on the phone, then match the native callback scheme/host/path and the backend MOBILE_RETURN_URI. Rebuild after native scheme changes. Expo Go is not this sample's development build.
- **Sandbox pending:** create the request first, then approve/simulate that payment and refresh it. A QR image or app return is not a receipt. Only project developers can use Sandbox Pay for that project.
- **Wallet reporting 403:** request the needed scopes on the payment app and obtain live owner consent. `all` needs both history scopes. Use `npm run wallet:report` only as the backend operator.

More: [configuration](CONFIGURATION.md), [troubleshooting](TROUBLESHOOTING.md), [sample API](API.md), [SDK/API reference](DEVELOPER_GUIDE.md), [security policy](../SECURITY.md).
