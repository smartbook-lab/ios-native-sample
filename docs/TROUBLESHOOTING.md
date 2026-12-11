# Troubleshooting

Start with [clone-to-run setup](SETUP.md) for installation, app registration and .env values.

| Symptom | Check / recovery |
| --- | --- |
| npm cannot find @smartbook/auth or @smartbook/smarteepay | Version 0.1.0 has not been published yet. Install the distribution's tarballs with npm; after publication use registry versions. |
| API unavailable / 500 / 503 | Verify the configured Smartbook developer APIs are reachable; inspect a sanitized request ID. The portal never falls back to a mock identity server. |
| Invalid configuration before request | Check mode-specific app ID/secret, HTTPS URL, exact origin without /v1, and explicit local sandbox opt-in. |
| 401 after login or restart | Session expired, state/cookie did not round-trip, or mode/credential version changed. Restart login. Production replicas must share Redis. |
| STATE_MISMATCH / expired code | Confirm callback host/path, SameSite cookie behavior, stored one-use state and verifier, and your clock. Do not retry an already consumed code. |
| Real phone cannot reach localhost | localhost belongs to the phone. Use an HTTPS backend reachable by that device and register that external /callback. |
| Native app never resumes | Match MOBILE_RETURN_URI, scheme/host/path and platform registration. Use an installed development build, not an unregistered custom scheme. |
| Receiving wallet missing | Create a live wallet request and have the selected target user approve it in Smartbook; confirm it in the portal with fresh MFA. Sandbox apps provision isolated mock wallets automatically. |
| 403 wallet balance/history | Verify app read scope and the owner's explicit read grant. source=all also needs wallet:transactions:all. |
| No older SmarteePay transactions | source=smarteepay uses explicit channel tags. Untagged legacy transfers are available with owner-approved source=all. |
| 409 idempotency conflict | Fetch the existing payment and compare your persisted order. Do not reuse one key for changed price/currency/receiver. |
| Payment stuck processing after a timeout | Poll the same payment ID with server credentials. The authenticated payment status can reconcile a committed transfer after a lost reply. |
| Duplicate charge/fulfillment concern | Keep the original key. Compare payment ID and the authenticated payment status; make your own fulfillment record unique per order/payment. |
| TOTP replay or 429 | Wait for a new authenticator code or the step-up window. Six failed login-code attempts require a new phone-approved challenge. Never disable MFA to work around the error. |

Log event names, SDK code, status and request ID. Do not log app secrets, access/session tokens, authorization codes, state/verifier pairs, full SmartARC proofs or raw financial-history exports. The SDK sanitizes its own errors, but application logging can still leak data.
