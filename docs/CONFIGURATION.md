# iOS native configuration reference

Start with [the complete clone-to-run guide](SETUP.md). Copy `.env.example` to `.env`; `npm start` loads it via Node's `--env-file=.env`. An existing shell environment variable takes precedence over the file, so clear stale exports when a value seems ignored. Restart the Node process after changes.

| Variable | Example / source | Meaning |
| --- | --- | --- |
| `NODE_ENV` | `development` | Backend runtime policy; production requires secure cookies, HTTPS and Redis. |
| `PORT` | `3001` | Node listener. Keep in sync with web proxy if changed. |
| `BIND_HOST` | `127.0.0.1` | Bind locally behind your TLS proxy. Only deliberately expose a network listener with your own access controls. |
| `PUBLIC_ORIGIN` | `https://your-sample-backend.example` | Externally visible browser/frontend origin, or native HTTPS backend. No path/query; generates /callback. |
| `SMARTBOOK_MODE` | `sandbox` | Integration capability, independent of Smartbook dev/stage/prod hosting. Must match both app IDs. |
| `SMARTBOOK_AUTH_APP_ID` | `Your auth app ID` | Copy from the separate Sign in with Smartbook app. |
| `SMARTBOOK_AUTH_APP_SECRET` | `Your auth app secret` | One-time secret, stored only on this backend. |
| `SMARTEEPAY_APP_ID` | `Your payment app ID` | Copy from the separate Pay with SmarteePay app in the same mode. |
| `SMARTEEPAY_APP_SECRET` | `Your payment app secret` | One-time secret, stored only on this backend. |
| `SMARTBOOK_API_URL` | `https://developers.smartbook.social` | Hosted SDK API origin, without /v1 or /api. Not the sample URL. |
| `SMARTBOOK_PORTAL_URL` | `https://developers.smartbook.social` | Hosted customer authorization origin; not the developer console hostname or your frontend. |
| `ALLOW_INSECURE_LOCALHOST` | `false` | Only permits sandbox HTTP loopback; false for HTTPS/native/live. |
| `SESSION_SECRET` | `Generate 32+ random characters` | Stable HMAC key for the demo order idempotency key; unique per sample/deployment. Rejects REPLACE placeholders. |
| `REDIS_URL` | `Unset locally` | Memory store for one local process only. Production requires authenticated Redis; use rediss:// for TLS. |
| `REDIS_PREFIX` | `smartbook-ios-native-sample:` | Unique key namespace; do not share it between independently configured samples. |
| `MOBILE_RETURN_URI` | `smartbook-ios-native-sample://auth/complete` | Native app return scheme/host/path; distinct from the Smartbook auth app /callback URL. |

## Origin and callback mapping

- Sample browser/backend origin: `https://your-sample-backend.example`. Replace with a real HTTPS host reachable from the native app.
- Auth app exact redirect: `https://your-sample-backend.example/callback`.
- Local Node listener: `http://127.0.0.1:3001`.
- Hosted Smartbook API and authorization origin: `https://developers.smartbook.social`.
- Developer account/project console: `https://developers-console.smartbook.social`.

For native apps, the HTTPS /callback belongs to the Node server, and MOBILE_RETURN_URI belongs to the installed app. They are not interchangeable. For React/Next/Nuxt, the public callback uses the frontend port while its development proxy forwards to the backend on 3001.

## Secrets and mode changes

Generate a session key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and save the result in your local `.env`, never the repo. Put the two app secrets in your server secret manager for deployment. Do not place them in VITE_, NEXT_PUBLIC_, NUXT_PUBLIC_, EXPO_PUBLIC_, Flutter --dart-define, Swift, Info.plist or Android BuildConfig. Native app configuration contains only a public backend URL.

Sandbox IDs start `sb_sandbox_`; live IDs start `sb_live_`. Create separate apps to change mode, then update both credential pairs together and restart. A live payment app needs its own approved receiving wallet. The developer and receiving-wallet owner may differ. Secret rotation immediately invalidates the old secret; update the backend and restart before retrying. The console prompts for fresh 2FA when rotating a secret or changing the receiving wallet.

See [production setup](PRODUCTION.md), [platform setup](PLATFORM.md), and [troubleshooting](TROUBLESHOOTING.md).
