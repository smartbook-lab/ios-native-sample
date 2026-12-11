# Production integration guide

## Public integration flow

```mermaid
sequenceDiagram
  participant A0 as Your app
  participant A1 as Your backend
  participant A2 as SmarteePay
  participant A3 as Customer
  A0->>A1: Checkout authorized order
  A1->>A2: Create with stable order key
  A2->>A0: Display checkout SmartARC
  A3->>A2: Review and approve in Smartbook
  A1->>A2: Read authenticated status
  A2->>A1: Succeeded with fee and net amounts
  A1->>A0: Fulfill the order once
```


The native/browser app talks to your backend. Your backend installs the npm SDKs, stores app secrets and creates state/PKCE authorization requests. Smartbook handles user approval. Your backend exchanges the one-use code and creates your application's session. The end user is not registered as a developer by signing into your app.

## Identity and privacy

Avatar is always included with the stable subject identifier. Name, email and verified status are optional user-selected claims limited to the scopes requested by your project. Do not assume a name or email is returned. Do not derive identity from display names; use sub. Keep access tokens, state, verifier, session tokens, QR proofs and app secrets out of logs and client bundles.

## Sessions and your backend

Browser sessions are HttpOnly, Secure in production and use CSRF plus exact-origin checks. Native samples open the system browser, protect their verifier in platform secure storage, and redeem a one-use handoff over HTTPS. A deep-link return is never treated as a bearer session. Production sample backends require shared Redis, a stable random session key, unique namespaces, TLS/authentication and a retention policy. The local in-memory store is not a multi-instance production store.

## Order authorization and fees

The sample has one fixed server-priced LKR 10.00 order per session. Replace it with your own durable order model, user/order authorization, price/currency and persisted idempotency key before commerce launch. The user pays the gross amount. SmarteePay's 3% fee is deducted from the recipient and rounded half up to minor units. A 1000-minor-unit payment has a 30-minor-unit fee and a 970-minor-unit net recipient amount. Sandbox models the same pricing with no real money.

Keep the same key and payload on retries. Treat pending, processing and timeouts as unresolved. Read the original payment status and fulfill exactly once only after your backend observes succeeded. A browser redirect, QR scan or return from Smartbook is not a payment receipt. Refund and checkout webhook endpoints are not exposed by this release.

## Receiving wallets and reporting

The receiving-wallet owner explicitly approves the application in Smartbook and may differ from the developer. Balance access needs wallet:balance; tagged SmarteePay history needs wallet:transactions; full history also needs wallet:transactions:all. Returned full history may include unrelated wallet activity; collect only what your product needs and protect its retention/export. Follow exclusive next_cursor pagination. Sandbox reports contain only that app's mock wallet data.

## Deployment and release

Use fixed HTTPS origins, exact registered callbacks, a server secret manager, supported runtime versions and a trusted ingress proxy. Never disable TLS validation. Preserve the sample's state/PKCE, session rotation, CSRF, order-ownership and idempotency controls when adapting it into framework server routes. Vite/Nuxt development proxies are not production ingress configuration.

Before release, install/test the packed SDKs; build the target framework/device; verify user sharing choices; test cancellation, replay, expired sessions, secret rotation, duplicate order keys, failed sandbox outcomes, reporting permission denial and pagination; then reconcile a controlled live checkout. Configure native signing and owned Universal Links/App Links. These are integration references with automated checks, not an independent security certification.
