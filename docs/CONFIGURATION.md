# Configuration reference

Configure the Node backend through `.env`, copied from `.env.example`. `npm start` loads it with Node's --env-file. The frontend/native app contains only a public backend URL; app credentials stay on this server.

| Variable | Meaning | Production requirement |
| --- | --- | --- |
| NODE_ENV | development or production | production |
| PUBLIC_ORIGIN | Externally visible frontend/backend origin; generates the exact /callback | HTTPS, fixed allowlisted host |
| PORT / BIND_HOST | Backend listener, default 3001 / 127.0.0.1 | Private behind the ingress proxy |
| SMARTBOOK_API_URL | Hosted developer API origin, without /v1 | HTTPS |
| SMARTBOOK_PORTAL_URL | Hosted portal used for system-browser sign-in | HTTPS |
| SMARTBOOK_MODE | sandbox or live | Explicit, credentials must match |
| SMARTBOOK_AUTH_APP_ID | Sign in with Smartbook app ID | Server environment |
| SMARTBOOK_AUTH_APP_SECRET | Auth app secret | Server secret manager |
| SMARTEEPAY_APP_ID | Separate SmarteePay app ID in the same mode | Server environment |
| SMARTEEPAY_APP_SECRET | SmarteePay app secret | Server secret manager |
| ALLOW_INSECURE_LOCALHOST | Explicit SDK loopback HTTP opt-in | false; never allowed for live mode |
| SESSION_SECRET | Stable HMAC key used to derive the demo order's idempotency key | 32+ random characters, unique per app |
| REDIS_URL | Shared session/flow/order mapping state | Required; authenticated TLS outside loopback |
| REDIS_PREFIX | Key namespace | Unique per sample/application/deployment |
| MOBILE_RETURN_URI | Fixed custom/verified return URI for mobile handoff | Registered in the native app; never caller supplied |

Generate a session key through your secret manager or `openssl rand -hex 32`; do not commit the output. The example value is a placeholder. Never put SMARTBOOK_AUTH_APP_SECRET or SMARTEEPAY_APP_SECRET in NEXT_PUBLIC_, VITE_, EXPO_PUBLIC_, Flutter --dart-define, Info.plist, BuildConfig or JavaScript shipped to a browser. A public app ID is not a substitute for server authentication.

The developer portal deployment (dev/stage/prod) and app integration mode (sandbox/live) are independent. Use a sandbox app through the production portal for your application's development. Tokens and payment/wallet data are isolated by mode.
