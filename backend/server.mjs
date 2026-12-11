import http from 'node:http';
import { readFile } from 'node:fs/promises';
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import {
  SmartbookAuth,
  createAuthorizationRequest,
  verifyState,
} from '@smartbook/auth/server';
import { SmarteePay } from '@smartbook/smarteepay';
import { createStore } from './store.mjs';

const production = process.env.NODE_ENV === 'production';
const publicOrigin = new URL(
  process.env.PUBLIC_ORIGIN || 'http://localhost:3001'
);
if (
  publicOrigin.origin !== publicOrigin.href.replace(/\/$/, '') ||
  publicOrigin.username ||
  publicOrigin.password ||
  (production && publicOrigin.protocol !== 'https:')
)
  throw Error('PUBLIC_ORIGIN must be an HTTPS origin in production');
const origin = publicOrigin.origin,
  mode = process.env.SMARTBOOK_MODE || 'sandbox';
const options = {
  baseUrl: process.env.SMARTBOOK_API_URL || 'https://developers.smartbook.social',
  appId: process.env.SMARTBOOK_AUTH_APP_ID,
  secret: process.env.SMARTBOOK_AUTH_APP_SECRET,
  mode,
  allowInsecureLocalhost:
    !production && process.env.ALLOW_INSECURE_LOCALHOST === 'true',
};
if (!options.appId || !options.secret || !process.env.SMARTEEPAY_APP_ID || !process.env.SMARTEEPAY_APP_SECRET) throw Error('Configure separate Smartbook auth and SmarteePay app IDs and secrets');
if (options.appId === process.env.SMARTEEPAY_APP_ID) throw Error('Sign-in and SmarteePay must use separate registered apps');
const auth = new SmartbookAuth(options),
  pay = new SmarteePay({...options, appId:process.env.SMARTEEPAY_APP_ID, secret:process.env.SMARTEEPAY_APP_SECRET}),
  store = await createStore();
const signingSecret =
  process.env.SESSION_SECRET ||
  (production ? '' : randomBytes(32).toString('hex'));
if (signingSecret.length < 32 || /REPLACE|PLACEHOLDER/i.test(signingSecret))
  throw Error('SESSION_SECRET must contain at least 32 random characters');
const redirectUri = origin + '/callback',
  mobileReturn =
    process.env.MOBILE_RETURN_URI || 'smartbooksample://auth/complete';
const mobileUrl = new URL(mobileReturn);
if (
  ['http:', 'javascript:', 'data:', 'file:', 'intent:'].includes(
    mobileUrl.protocol
  ) ||
  mobileUrl.username ||
  mobileUrl.password ||
  mobileUrl.hash ||
  mobileUrl.search ||
  mobileUrl.pathname !== '/complete'
)
  throw Error(
    'Use a fixed mobile return URI ending in /complete without query or fragment'
  );
const hash = (value) => createHash('sha256').update(value).digest('hex');
const random = () => randomBytes(32).toString('base64url');
const cookieName = production
  ? '__Host-sb_sample_session'
  : 'sb_sample_session';
const flowCookieName = production ? '__Host-sb_sample_flow' : 'sb_sample_flow';
const same = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
function cookie(req, name) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((value) => value.startsWith(name + '='))
    ?.slice(name.length + 1);
}
const cookieHeader = (name, value, age) =>
  `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${
    production ? '; Secure' : ''
  }`;
async function jsonBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''))
    throw Object.assign(Error('Send application/json'), { status: 415 });
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 16384)
      throw Object.assign(Error('Request too large'), { status: 413 });
  }
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw Object.assign(Error('Invalid JSON'), { status: 400 });
  }
}
async function session(req) {
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  const token = bearer || cookie(req, cookieName);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw Object.assign(Error('Sign in first'), { status: 401 });
  const key = hash(token),
    record = await store.get('session:' + key);
  if (!record)
    throw Object.assign(Error('Session expired; sign in again'), {
      status: 401,
    });
  return { key, record, bearer: Boolean(bearer) };
}
function csrf(req, s) {
  if (s.bearer) {
    if (req.headers.origin && req.headers.origin !== origin)
      throw Object.assign(Error('Origin rejected'), { status: 403 });
    return;
  }
  if (
    req.headers.origin !== origin ||
    !same(req.headers['x-csrf-token'], s.record.csrf)
  )
    throw Object.assign(Error('CSRF verification failed'), { status: 403 });
}
async function beginLogin(res, mobileId) {
  const request = await createAuthorizationRequest({
    portalUrl: process.env.SMARTBOOK_PORTAL_URL || 'https://developers.smartbook.social',
    appId: options.appId,
    redirectUri,
    mode,
    allowInsecureLocalhost: options.allowInsecureLocalhost,
  });
  const id = random();
  await store.set(
    'flow:' + hash(id),
    { state: request.state, verifier: request.verifier, mobileId },
    600
  );
  res.setHeader('Set-Cookie', cookieHeader(flowCookieName, id, 600));
  res.writeHead(302, { Location: request.url });
  res.end();
}
export const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  const send = (status, value) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(value));
  };
  try {
    if (
      !(await store.rate(
        'rate:' + hash(req.socket.remoteAddress || 'unknown'),
        120
      ))
    )
      return send(429, { error: 'Too many requests' });
    const url = new URL(req.url, origin);
    if (url.pathname === '/health') return send(200, { status: 'ok', mode });
    if (url.pathname === '/login' && req.method === 'GET')
      return beginLogin(res);
    if (url.pathname === '/mobile/login' && req.method === 'GET') {
      const id = url.searchParams.get('request_id'),
        nonce = url.searchParams.get('nonce');
      if (
        !id ||
        !nonce ||
        !/^[A-Za-z0-9_-]{43}$/.test(id) ||
        !/^[A-Za-z0-9_-]{43}$/.test(nonce) ||
        !(await store.take('mobile-bootstrap:' + hash(id + ':' + nonce)))
      )
        return send(410, { error: 'Mobile login expired or already started' });
      return beginLogin(res, id);
    }
    if (url.pathname === '/callback' && req.method === 'GET') {
      const sid = cookie(req, flowCookieName),
        flow = sid && (await store.get('flow:' + hash(sid)));
      if (!flow) return send(401, { error: 'Login expired; restart sign-in' });
      verifyState(url.searchParams.get('state'), flow.state);
      const claimed = await store.take('flow:' + hash(sid));
      if (!claimed) return send(409, { error: 'Callback already consumed' });
      const tokens = await auth.exchangeCode({
        code: url.searchParams.get('code'),
        redirectUri,
        verifier: claimed.verifier,
        state: url.searchParams.get('state'),
        expectedState: claimed.state,
      });
      const user = await auth.userinfo(tokens.access_token);
      res.setHeader('Set-Cookie', cookieHeader(flowCookieName, '', 0));
      if (claimed.mobileId) {
        const mobile = await store.get('mobile:' + hash(claimed.mobileId));
        if (!mobile) return send(410, { error: 'Mobile request expired' });
        await store.set(
          'mobile:' + hash(claimed.mobileId),
          { ...mobile, user },
          120
        );
        const target = new URL(mobileReturn);
        target.searchParams.set('handoff', claimed.mobileId);
        res.writeHead(302, { Location: target.href });
        return res.end();
      }
      const token = random(),
        old = cookie(req, cookieName);
      if (old) await store.del('session:' + hash(old));
      await store.set('session:' + hash(token), { user, csrf: random() }, 3600);
      res.setHeader('Set-Cookie', [
        cookieHeader(flowCookieName, '', 0),
        cookieHeader(cookieName, token, 3600),
      ]);
      res.writeHead(302, { Location: origin + '/' });
      return res.end();
    }
    if (url.pathname === '/mobile/start' && req.method === 'POST') {
      const input = await jsonBody(req);
      if (
        typeof input.code_challenge !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(input.code_challenge)
      )
        return send(400, { error: 'S256 device challenge required' });
      const id = random(),
        nonce = random();
      await store.set(
        'mobile:' + hash(id),
        { code_challenge: input.code_challenge },
        600
      );
      await store.set('mobile-bootstrap:' + hash(id + ':' + nonce), true, 600);
      return send(200, {
        request_id: id,
        login_url:
          origin + '/mobile/login?request_id=' + id + '&nonce=' + nonce,
      });
    }
    if (url.pathname === '/mobile/complete' && req.method === 'POST') {
      const input = await jsonBody(req);
      if (
        typeof input.request_id !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(input.request_id) ||
        typeof input.verifier !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(input.verifier)
      )
        return send(400, { error: 'Invalid mobile handoff' });
      const key = 'mobile:' + hash(input.request_id),
        record = await store.get(key),
        challenge = createHash('sha256')
          .update(input.verifier)
          .digest('base64url');
      if (!record?.user || !same(challenge, record.code_challenge))
        return send(401, {
          error:
            'Mobile login is unapproved, expired or belongs to another device',
        });
      const consumed = await store.take(key);
      if (!consumed?.user)
        return send(409, { error: 'Mobile handoff already used' });
      const token = random();
      await store.set(
        'session:' + hash(token),
        { user: consumed.user, csrf: random() },
        3600
      );
      return send(200, {
        session_token: token,
        expires_in: 3600,
        user: consumed.user,
      });
    }
    if (url.pathname === '/api/me' && req.method === 'GET') {
      const s = await session(req);
      return send(200, {
        user: s.record.user,
        csrf_token: s.record.csrf,
        mode,
      });
    }
    if (url.pathname === '/api/logout' && req.method === 'POST') {
      const s = await session(req);
      csrf(req, s);
      await store.del('session:' + s.key);
      res.setHeader('Set-Cookie', cookieHeader(cookieName, '', 0));
      return send(200, { ok: true });
    }
    if (url.pathname === '/api/checkout' && req.method === 'POST') {
      const s = await session(req);
      csrf(req, s);
      const input = await jsonBody(req);
      if (Object.keys(input).length)
        return send(400, {
          error: 'Demo checkout accepts no caller-supplied price or wallet',
        });
      // Fixed demo order: one logical payment per session. Real shops must load an
      // authorized order and its stable key from their own order database.
      const key = createHmac('sha256', signingSecret)
        .update(s.key + ':demo-order-v1')
        .digest('hex');
      const payment = await pay.createPayment(
        { amount: 1000, currency: 'LKR' },
        { idempotencyKey: key }
      );
      await store.set('payment:' + payment.payment_id, { owner: s.key }, 3600);
      return send(200, payment);
    }
    if (url.pathname.startsWith('/api/payments/') && req.method === 'GET') {
      const s = await session(req),
        id = url.pathname.slice('/api/payments/'.length),
        order = await store.get('payment:' + id);
      if (!order || order.owner !== s.key)
        return send(404, { error: 'Payment not found' });
      return send(200, await pay.getPayment(id));
    }
    const staticFiles = {
      '/': 'index.html',
      '/app.js': 'app.js',
      '/style.css': 'style.css',
    };
    if (req.method === 'GET' && staticFiles[url.pathname]) {
      const data = await readFile(
        new URL('../public/' + staticFiles[url.pathname], import.meta.url)
      );
      res.writeHead(200, {
        'Content-Type':
          url.pathname === '/'
            ? 'text/html; charset=utf-8'
            : url.pathname === '/app.js'
            ? 'text/javascript'
            : 'text/css',
      });
      return res.end(data);
    }
    send(404, { error: 'Not found' });
  } catch (error) {
    console.error(
      JSON.stringify({
        event: 'sample_request_failed',
        code: error.code || 'REQUEST_FAILED',
        request_id: error.requestId,
      })
    );
    const status =
      error.status ||
      (error.code === 'STATE_MISMATCH'
        ? 401
        : error.code === 'INVALID_ARGUMENT'
        ? 400
        : 502);
    send(status, {
      error:
        status < 500
          ? error.message
          : 'Service request failed; check backend configuration and retry the same order',
      code: error.code || 'REQUEST_FAILED',
      request_id: error.requestId,
    });
  }
});
server.listen(
  Number(process.env.PORT || 3001),
  process.env.BIND_HOST || '127.0.0.1',
  () => console.log(`Sample backend ready; integration mode=${mode}`)
);
async function stop() {
  server.closeAllConnections();
  server.close();
  await store.close?.();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
