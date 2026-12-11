import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const random = () => randomBytes(32).toString('base64url');
const appId = 'sb_sandbox_' + random(),
  secret = 'sb_sandbox_secret_' + random(),
  paymentAppId = 'sb_sandbox_' + random(),
  paymentSecret = 'sb_sandbox_secret_' + random(),
  subject = 'a'.repeat(24),
  codes = new Map(),
  tokens = new Set(),
  payments = new Map();
let child,
  log = '',
  expectedRedirect = '',
  paid = false;
async function port() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}
const fixture = http.createServer(async (req, res) => {
  const send = (code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    let raw = '';
    for await (const part of req) raw += part;
    const body = raw ? JSON.parse(raw) : {};
    if (url.pathname === '/v1/userinfo') {
      if (!tokens.has(req.headers.authorization?.replace(/^Bearer /, '')))
        return send(401, { error: 'Invalid fixture token' });
      return send(200, {
        sub: subject,
        avatar: 'https://images.example/avatar.png',
        avatar_version: 1,
        mode: 'sandbox',
      });
    }
    if (
      req.headers.authorization !==
      `Basic ${Buffer.from(url.pathname === '/v1/token' ? `${appId}:${secret}` : `${paymentAppId}:${paymentSecret}`).toString('base64')}`
    )
      return send(401, { error: 'Invalid fixture credentials' });
    if (url.pathname === '/v1/token') {
      const expected = codes.get(body.code);
      if (
        !expected ||
        body.redirect_uri !== expectedRedirect ||
        createHash('sha256').update(body.code_verifier).digest('base64url') !==
          expected
      )
        return send(401, { error: 'Invalid fixture code/PKCE' });
      codes.delete(body.code);
      const token = random();
      tokens.add(token);
      return send(200, {
        access_token: token,
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid',
        mode: 'sandbox',
      });
    }
    if (url.pathname === '/v1/payments' && req.method === 'POST') {
      assert.deepEqual(body, { amount: 1000, currency: 'LKR' });
      const key = req.headers['idempotency-key'];
      assert.match(key, /^[a-f0-9]{64}$/);
      if (!payments.has(key))
        payments.set(key, {
          payment_id: 'dp_sandbox_' + random(),
          app_id: paymentAppId,
          mode: 'sandbox',
          mock: true,
          amount: 1000,
          fee_bps: 300,
          fee_minor: 30,
          recipient_minor: 970,
          currency: 'LKR',
          status: 'pending',
          expires_at: new Date(Date.now() + 300000).toISOString(),
          created_at: new Date().toISOString(),
        });
      return send(200, payments.get(key));
    }
    if (url.pathname.startsWith('/v1/payments/')) {
      const payment = [...payments.values()].find(
        (row) => row.payment_id === url.pathname.split('/').at(-1)
      );
      if (!payment) return send(404, { error: 'Not found' });
      return send(200, { ...payment, status: paid ? 'succeeded' : 'pending' });
    }
    send(404, { error: 'Unknown fixture endpoint' });
  } catch (error) {
    send(400, { error: error.message });
  }
});
await new Promise((resolve, reject) => {
  fixture.once('error', reject);
  fixture.listen(0, '127.0.0.1', resolve);
});
const samplePort = await port(),
  origin = `http://127.0.0.1:${samplePort}`;
expectedRedirect = origin + '/callback';
const call = async (
  path,
  { method = 'GET', body, cookie, token, csrf, originHeader } = {}
) =>
  fetch(origin + path, {
    method,
    redirect: 'manual',
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
      ...(originHeader ? { Origin: originHeader } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const cookies = (response) =>
  response.headers.getSetCookie().map((value) => value.split(';')[0]);
function authorize(location) {
  const url = new URL(location),
    code = random();
  codes.set(code, url.searchParams.get('code_challenge'));
  return { code, state: url.searchParams.get('state') };
}
try {
  child = spawn(process.execPath, ['backend/server.mjs'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: {
      ...process.env,
      NODE_ENV: 'development',
      REDIS_URL: '',
      PORT: String(samplePort),
      PUBLIC_ORIGIN: origin,
      SMARTBOOK_API_URL: `http://127.0.0.1:${fixture.address().port}`,
      SMARTBOOK_PORTAL_URL: 'https://developers.smartbook.social',
      SMARTBOOK_MODE: 'sandbox',
      SMARTBOOK_AUTH_APP_ID: appId,
      SMARTEEPAY_APP_ID: paymentAppId,
      SMARTBOOK_AUTH_APP_SECRET: secret,
      SMARTEEPAY_APP_SECRET: paymentSecret,
      ALLOW_INSECURE_LOCALHOST: 'true',
      SESSION_SECRET: randomBytes(32).toString('hex'),
      MOBILE_RETURN_URI: 'smartbook-test-sample://auth/complete',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });
  let ready = false;
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error('Sample backend exited early');
    try {
      if ((await call('/health')).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true);
  assert.equal((await call('/api/me')).status, 401);
  const login = await call('/login'),
    flowCookie = cookies(login).find((c) => c.startsWith('sb_sample_flow=')),
    approval = authorize(login.headers.get('location'));
  assert.equal(
    (
      await call('/callback?code=' + approval.code + '&state=wrong', {
        cookie: flowCookie,
      })
    ).status,
    401
  );
  const callback = await call('/callback?' + new URLSearchParams(approval), {
    cookie: flowCookie,
  });
  assert.equal(callback.status, 302);
  const sessionCookie = cookies(callback).find((c) =>
    c.startsWith('sb_sample_session=')
  );
  assert.ok(sessionCookie);
  assert.match(callback.headers.get('set-cookie'), /HttpOnly/);
  const me = await (await call('/api/me', { cookie: sessionCookie })).json();
  assert.equal(me.user.sub, subject);
  assert.equal(me.user.email, undefined);
  assert.ok(me.user.avatar);
  assert.equal(
    (
      await call('/api/checkout', {
        method: 'POST',
        body: {},
        cookie: sessionCookie,
        csrf: me.csrf_token,
        originHeader: 'https://evil.example',
      })
    ).status,
    403
  );
  assert.equal(
    (
      await call('/api/checkout', {
        method: 'POST',
        body: { amount: 1 },
        cookie: sessionCookie,
        csrf: me.csrf_token,
        originHeader: origin,
      })
    ).status,
    400
  );
  const checkout = () =>
    call('/api/checkout', {
      method: 'POST',
      body: {},
      cookie: sessionCookie,
      csrf: me.csrf_token,
      originHeader: origin,
    });
  const first = await (await checkout()).json(),
    retry = await (await checkout()).json();
  assert.equal(first.payment_id, retry.payment_id);
  assert.equal(payments.size, 1);
  assert.equal(first.fee_minor, 30);
  assert.equal(first.recipient_minor, 970);
  paid = true;
  assert.equal(
    (
      await (
        await call('/api/payments/' + first.payment_id, {
          cookie: sessionCookie,
        })
      ).json()
    ).status,
    'succeeded'
  );
  const verifier = random(),
    challenge = createHash('sha256').update(verifier).digest('base64url');
  const start = await (
    await call('/mobile/start', {
      method: 'POST',
      body: { code_challenge: challenge },
    })
  ).json();
  const browser = await fetch(start.login_url, { redirect: 'manual' });
  assert.equal(browser.status, 302);
  assert.equal(
    (await fetch(start.login_url, { redirect: 'manual' })).status,
    410
  );
  const mobileCookie = cookies(browser).find((c) =>
      c.startsWith('sb_sample_flow=')
    ),
    mobileApproval = authorize(browser.headers.get('location'));
  const mobileCallback = await call(
    '/callback?' + new URLSearchParams(mobileApproval),
    { cookie: mobileCookie }
  );
  assert.equal(mobileCallback.status, 302);
  const returned = new URL(mobileCallback.headers.get('location'));
  assert.equal(returned.searchParams.get('handoff'), start.request_id);
  assert.equal(returned.searchParams.has('session_token'), false);
  assert.equal(
    (
      await call('/mobile/complete', {
        method: 'POST',
        body: { request_id: start.request_id, verifier: random() },
      })
    ).status,
    401
  );
  const complete = await (
    await call('/mobile/complete', {
      method: 'POST',
      body: { request_id: start.request_id, verifier },
    })
  ).json();
  assert.ok(complete.session_token);
  assert.equal(
    (await call('/api/me', { token: complete.session_token })).status,
    200
  );
  assert.equal(
    (
      await call('/mobile/complete', {
        method: 'POST',
        body: { request_id: start.request_id, verifier },
      })
    ).status,
    401
  );
  assert.equal(
    (
      await call('/api/logout', {
        method: 'POST',
        body: {},
        cookie: sessionCookie,
        csrf: me.csrf_token,
        originHeader: origin,
      })
    ).status,
    200
  );
  assert.equal((await call('/api/me', { cookie: sessionCookie })).status, 401);
  console.log(
    'PASS packed npm SDK imports, state/PKCE, CSRF, fixed server price, idempotency, fee fields, status, device-bound mobile handoff, replay rejection and logout.'
  );
} catch (error) {
  console.error(error.stack);
  console.error(log);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 4000).unref();
    });
  }
  fixture.closeAllConnections();
  await new Promise((resolve) => fixture.close(resolve));
}
