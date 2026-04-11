const appBaseUrl = (process.env.COCO_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
const backendBaseUrl = (process.env.COCO_BACKEND_URL || 'http://127.0.0.1:3001').replace(/\/+$/, '');
const adminApiKey = process.env.ADMIN_API_KEY || 'dev-admin-key';

const cookieJar = new Map();

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function containsCurrentUser(html, displayName) {
  const escapedName = displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`当前登录：(?:<!-- -->)?${escapedName}`);
  return pattern.test(html);
}

function buildCookieHeader() {
  return Array.from(cookieJar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function applySetCookies(response) {
  const setCookies =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : response.headers.get('set-cookie')
        ? [response.headers.get('set-cookie')]
        : [];

  for (const rawCookie of setCookies) {
    if (!rawCookie) continue;
    const [pair, ...attributes] = rawCookie.split(';').map((part) => part.trim());
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;

    const name = pair.slice(0, eqIndex);
    const value = pair.slice(eqIndex + 1);
    const lowerAttrs = attributes.map((attr) => attr.toLowerCase());
    const maxAgeAttr = lowerAttrs.find((attr) => attr.startsWith('max-age='));
    const expiresAttr = lowerAttrs.find((attr) => attr.startsWith('expires='));

    const isExpired =
      value === '' ||
      maxAgeAttr === 'max-age=0' ||
      (expiresAttr && Number.isFinite(Date.parse(expiresAttr.slice('expires='.length))) && Date.parse(expiresAttr.slice('expires='.length)) <= Date.now());

    if (isExpired) {
      cookieJar.delete(name);
    } else {
      cookieJar.set(name, value);
    }
  }
}

async function request(url, init = {}) {
  const headers = new Headers(init.headers || {});
  const cookieHeader = buildCookieHeader();
  if (cookieHeader) {
    headers.set('cookie', cookieHeader);
  }

  const response = await fetch(url, {
    ...init,
    headers,
    redirect: 'manual',
  });

  applySetCookies(response);
  return response;
}

async function readJson(response) {
  return JSON.parse(await response.text());
}

async function main() {
  const inviteRes = await fetch(`${backendBaseUrl}/admin/invite-codes`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-admin-key': adminApiKey,
    },
    body: JSON.stringify({ count: 1, note: 'coco-app smoke auth' }),
  });
  assert(inviteRes.ok, `create invite failed: ${inviteRes.status}`);
  const inviteCode = (await readJson(inviteRes)).inviteCodes?.[0]?.code;
  assert(inviteCode, 'invite code missing');

  const account = `smokeuser${Date.now()}`;
  const password = 'password123';

  const registerRes = await request(`${appBaseUrl}/auth/register`, {
    method: 'POST',
    body: new URLSearchParams({
      inviteCode,
      displayName: 'Smoke User',
      account,
      password,
    }),
  });
  assert(registerRes.status === 307, `register expected 307, got ${registerRes.status}`);
  assert(registerRes.headers.get('location')?.includes('/login?registered=1'), 'register should redirect back to login page');
  assert(!cookieJar.has('coco_access_token'), 'register should not create access token cookie');
  assert(!cookieJar.has('coco_refresh_token'), 'register should not create refresh token cookie');

  const logoutRes = await request(`${appBaseUrl}/logout`, {
    method: 'POST',
  });
  assert(logoutRes.status === 307, `logout expected 307, got ${logoutRes.status}`);
  assert(!cookieJar.has('coco_access_token'), 'logout should clear access token cookie');
  assert(!cookieJar.has('coco_refresh_token'), 'logout should clear refresh token cookie');

  const loginRes = await request(`${appBaseUrl}/auth/login`, {
    method: 'POST',
    body: new URLSearchParams({
      account,
      password,
    }),
  });
  assert(loginRes.status === 307, `login expected 307, got ${loginRes.status}`);
  assert(cookieJar.has('coco_access_token'), 'login missing access token cookie');
  assert(cookieJar.has('coco_refresh_token'), 'login missing refresh token cookie');

  const homeRes = await request(`${appBaseUrl}/`);
  const homeHtml = await homeRes.text();
  assert(homeRes.status === 200, `home expected 200 after login, got ${homeRes.status}`);
  assert(containsCurrentUser(homeHtml, 'Smoke User'), 'home page did not render logged-in user');

  cookieJar.delete('coco_access_token');

  const refreshRedirectRes = await request(`${appBaseUrl}/`);
  assert(refreshRedirectRes.status === 307, `missing access token should redirect, got ${refreshRedirectRes.status}`);
  const refreshPath = refreshRedirectRes.headers.get('location');
  assert(refreshPath?.startsWith('/auth/refresh'), `expected redirect to /auth/refresh, got ${refreshPath}`);

  const refreshRes = await request(new URL(refreshPath, appBaseUrl).toString());
  assert(refreshRes.status === 307, `refresh expected redirect back, got ${refreshRes.status}`);
  assert(cookieJar.has('coco_access_token'), 'refresh should restore access token cookie');
  assert(cookieJar.has('coco_refresh_token'), 'refresh should keep refresh token cookie');

  const refreshedHomeRes = await request(`${appBaseUrl}/`);
  const refreshedHomeHtml = await refreshedHomeRes.text();
  assert(refreshedHomeRes.status === 200, `home expected 200 after refresh, got ${refreshedHomeRes.status}`);
  assert(containsCurrentUser(refreshedHomeHtml, 'Smoke User'), 'home page did not render user after refresh');

  console.log(
    JSON.stringify(
      {
        ok: true,
        appBaseUrl,
        backendBaseUrl,
        account,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
