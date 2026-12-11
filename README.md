# Smartbook iOS native sample

Sign in with Smartbook and Pay with SmarteePay using a standalone Node backend. App secrets stay on the server. Public repository: [ios-native-sample](https://github.com/smartbook-social/ios-native-sample/tree/develop), default branch `develop`.

## Start here: clone to run

**[Complete setup guide →](docs/SETUP.md)** — prerequisites, direct npm installation, two app registrations, a complete annotated `.env`, exact callbacks, platform configuration, run/build commands, smoke tests and troubleshooting.

```sh
git clone --branch develop --single-branch https://github.com/smartbook-social/ios-native-sample.git
cd ios-native-sample
npm install
# Continue at docs/SETUP.md for app registration and .env configuration.
```

Requires Node.js 22+ (24 recommended), npm, a Smartbook developer account with separate console 2FA, and two sandbox apps: one for auth and one for SmarteePay. macOS, Xcode with the iOS platform/Simulator installed, and XcodeGen. The app targets iOS 16+. Select a signing team for a physical device.

The SDK source repositories are [sdk-auth](https://github.com/smartbook-lab/sdk-auth/tree/develop) and [sdk-smarteepay](https://github.com/smartbook-lab/sdk-smarteepay/tree/develop). Both SDKs are published as version 0.1.1; npm install fetches them directly. The setup guide also documents optional local source testing. No internal Smartbook server checkout is needed.

## Run after configuration

```sh
# Install XcodeGen if needed (macOS/Homebrew):
brew install xcodegen
xcodegen generate
open SmartbookNativeSample.xcodeproj
# Start the configured backend in another terminal:
npm start
```

Configure the phone-reachable HTTPS backend URL and native return URI before launching. See the platform-specific instructions in the setup guide.

## Documentation

- [Clone-to-run setup](docs/SETUP.md)
- [Every .env variable and callback mapping](docs/CONFIGURATION.md)
- [Platform prerequisites and build](docs/PLATFORM.md)
- [Architecture, security and production acceptance](docs/PRODUCTION.md)
- [Sample backend API](docs/API.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Smartbook SDK/API guide](docs/DEVELOPER_GUIDE.md)
- [Security policy](SECURITY.md)

## Integration flow

```mermaid
sequenceDiagram
  participant App as Your app
  participant Backend as Your backend
  participant Smartbook as Smartbook
  participant User as User
  App->>Backend: Begin sign-in
  Backend->>Smartbook: Redirect with state and PKCE
  Smartbook->>User: Review optional sharing fields
  User->>Smartbook: Approve sign-in
  Smartbook->>Backend: Return one-use authorization code
  Backend->>Smartbook: Exchange code and read userinfo
  Backend->>App: Create your application session
```

Sign-in is free. Users can choose optional name, email and verified fields; avatar is always shared. SmarteePay charges 3%, deducted from the recipient. For the demo LKR 10.00 order (1000 minor units), the recipient gets 970 and the fee is 30 minor units.

Use **Settings → Developer → Sandbox Pay** for sandbox SmartARC mock payments, or simulate in the developer console/API playground. For live payments, the payer uses **Smartbook → left drawer → SmarteePay**. Fulfill only after your backend reads authenticated `succeeded` status; a QR scan or app return alone is not proof of payment.

## Validation and optional reports

```sh
npm test
npm run test:integration
# Backend operator only, with approved payment-app reporting scopes:
npm run wallet:report
npm run wallet:report -- all
```

The first test checks one-use storage. The integration test uses a synthetic local provider and does not charge a real wallet. Full history needs `wallet:transactions:all` as well as `wallet:transactions`; live reports need explicit receiving-owner consent. Protect financial data and do not expose the operator script as a public customer endpoint.

Before commerce deployment, replace the demo's one-order-per-session flow with durable authorized orders, use production Redis and HTTPS, configure native signing/app links where applicable, and complete the production acceptance checks. See [PRODUCTION.md](docs/PRODUCTION.md).
