# Sample backend API

This contract belongs to the sample's backend, not the Smartbook developer API. The backend installs both npm SDKs and owns credentials. Routes are same-origin for web clients and fixed-HTTPS-origin for native clients. JSON bodies are limited to 16 KiB. Responses are no-store; sensitive data is not logged.

| Route | Authentication / behavior |
| --- | --- |
| GET /health | Reports backend status and app integration mode; no secrets. |
| GET /login | Begins server-stored state/PKCE login; redirects to Smartbook. |
| GET /callback?code=…&state=… | Exact registered redirect; verifies and consumes state, exchanges code once, creates a rotated session. |
| GET /api/me | Requires browser cookie or native backend Bearer session; returns user, CSRF token and mode. |
| POST /api/logout | Session required; browser requests also require exact Origin and x-csrf-token. |
| POST /api/checkout | Same auth/CSRF boundary; JSON `{}` only. Backend owns the fixed demo order, amount, receiver and stable key. |
| GET /api/payments/:id | Session required; payment must belong to that session's order mapping. |
| POST /mobile/start | JSON `{code_challenge}` with S256 of a 32-byte device verifier. Returns request_id and one-use HTTPS login_url. |
| GET /mobile/login?request_id=…&nonce=… | Consumes the bootstrap nonce once and begins the backend's Smartbook flow. |
| POST /mobile/complete | JSON `{request_id,verifier}`; approved handoff and original device verifier required; consumes once and returns backend session token. |

Browser mutations send `Content-Type: application/json` and `x-csrf-token`, with a cookie kept HttpOnly. Native clients send the backend session in `Authorization: Bearer …`; the app never sees the Smartbook app secret or upstream access token. Wrong/expired sessions return 401, CSRF/permission failures 403, unknown owned payments 404, replay/conflict 409, expired flow 410, request limits 429 and uncertain upstream errors 502/503.

The mobile return URI contains only a short-lived handoff ID. The verifier is kept in platform secure storage and sent only in the HTTPS completion body. Do not replace it with a bearer token in a deep link. Deploy an explicit fixed return URI; the client cannot supply an arbitrary redirect.
