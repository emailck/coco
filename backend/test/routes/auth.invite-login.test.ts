import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { prisma } from '../../src/lib/db';
import { hashToken } from '../../src/lib/auth';

async function createInviteCode(fastify: ReturnType<typeof Fastify>, note: string) {
  const createInvite = await fastify.inject({
    method: 'POST',
    url: '/admin/invite-codes',
    headers: {
      'x-admin-key': process.env.ADMIN_API_KEY,
    },
    payload: {
      count: 1,
      note,
    },
  });

  assert.equal(createInvite.statusCode, 200);
  const inviteBody = createInvite.json();
  const inviteCode = inviteBody.inviteCodes[0]?.code;
  assert.ok(inviteCode);
  return inviteCode as string;
}

test('register creates account credentials and token pair', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const inviteCode = await createInviteCode(fastify, 'auth-register-test');
    const account = `keke-mama-${Date.now()}`;

    const registerRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '可可妈妈',
        account,
        password: 'password123',
      },
    });

    assert.equal(registerRes.statusCode, 200);
    const registerBody = registerRes.json();
    assert.ok(registerBody.accessToken);
    assert.ok(registerBody.refreshToken);
    assert.equal(registerBody.user.displayName, '可可妈妈');
    assert.equal(registerBody.user.account, account);

    const createdUser = await prisma.user.findUnique({
      where: { id: registerBody.user.id },
      select: {
        account: true,
        passwordHash: true,
      },
    });

    assert.equal(createdUser?.account, account);
    assert.ok(createdUser?.passwordHash);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});

test('invite code is only consumed after successful registration', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const inviteCode = await createInviteCode(fastify, 'auth-invite-consume-test');

    const failedRegisterRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '',
        account: `consume-check-${Date.now()}`,
        password: 'password123',
      },
    });

    assert.equal(failedRegisterRes.statusCode, 400);
    assert.equal(failedRegisterRes.json().error, 'display_name_required');

    const inviteAfterFailure = await prisma.inviteCode.findUnique({
      where: { code: inviteCode },
      select: {
        userId: true,
        lastUsedAt: true,
      },
    });

    assert.equal(inviteAfterFailure?.userId, null);
    assert.equal(inviteAfterFailure?.lastUsedAt, null);

    const successAccount = `consume-success-${Date.now()}`;
    const successRegisterRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '邀请码验证用户',
        account: successAccount,
        password: 'password123',
      },
    });

    assert.equal(successRegisterRes.statusCode, 200);
    const successBody = successRegisterRes.json();

    const inviteAfterSuccess = await prisma.inviteCode.findUnique({
      where: { code: inviteCode },
      select: {
        userId: true,
        lastUsedAt: true,
      },
    });

    assert.equal(inviteAfterSuccess?.userId, successBody.user.id);
    assert.ok(inviteAfterSuccess?.lastUsedAt);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});

test('login issues a fresh token pair for an existing account', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const inviteCode = await createInviteCode(fastify, 'auth-login-test');
    const account = `keke-baba-${Date.now()}`;

    const registerRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '可可爸爸',
        account,
        password: 'password123',
      },
    });

    assert.equal(registerRes.statusCode, 200);
    const registerBody = registerRes.json();

    const loginRes = await fastify.inject({
      method: 'POST',
      url: '/auth/login',
      payload: {
        account,
        password: 'password123',
      },
    });

    assert.equal(loginRes.statusCode, 200);
    const loginBody = loginRes.json();
    assert.ok(loginBody.accessToken);
    assert.ok(loginBody.refreshToken);
    assert.equal(loginBody.user.id, registerBody.user.id);
    assert.notEqual(loginBody.accessToken, registerBody.accessToken);
    assert.notEqual(loginBody.refreshToken, registerBody.refreshToken);

    const meRes = await fastify.inject({
      method: 'GET',
      url: '/auth/me',
      headers: {
        authorization: `Bearer ${loginBody.accessToken}`,
      },
    });

    assert.equal(meRes.statusCode, 200);
    assert.equal(meRes.json().user.id, registerBody.user.id);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});

test('expired access token and expired refresh token are rejected', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const inviteCode = await createInviteCode(fastify, 'auth-expired-test');
    const account = `keke-ayi-${Date.now()}`;

    const registerRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '可可阿姨',
        account,
        password: 'password123',
      },
    });

    assert.equal(registerRes.statusCode, 200);
    const registerBody = registerRes.json();

    await prisma.authSession.updateMany({
      where: {
        accessTokenHash: hashToken(registerBody.accessToken),
      },
      data: {
        accessTokenExpiresAt: new Date(Date.now() - 60_000),
      },
    });

    const meRes = await fastify.inject({
      method: 'GET',
      url: '/auth/me',
      headers: {
        authorization: `Bearer ${registerBody.accessToken}`,
      },
    });

    assert.equal(meRes.statusCode, 401);

    await prisma.authSession.updateMany({
      where: {
        refreshTokenHash: hashToken(registerBody.refreshToken),
      },
      data: {
        refreshTokenExpiresAt: new Date(Date.now() - 60_000),
      },
    });

    const refreshRes = await fastify.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: {
        refreshToken: registerBody.refreshToken,
      },
    });

    assert.equal(refreshRes.statusCode, 401);
    assert.equal(refreshRes.json().error, 'refresh_token_invalid');
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});

test('refresh and logout rotate and revoke session tokens', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const inviteCode = await createInviteCode(fastify, 'auth-refresh-logout-test');
    const account = `keke-nainai-${Date.now()}`;

    const registerRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: '可可奶奶',
        account,
        password: 'password123',
      },
    });

    assert.equal(registerRes.statusCode, 200);
    const registerBody = registerRes.json();

    const refreshRes = await fastify.inject({
      method: 'POST',
      url: '/auth/refresh',
      payload: {
        refreshToken: registerBody.refreshToken,
      },
    });

    assert.equal(refreshRes.statusCode, 200);
    const refreshBody = refreshRes.json();
    assert.ok(refreshBody.accessToken);
    assert.ok(refreshBody.refreshToken);
    assert.notEqual(refreshBody.accessToken, registerBody.accessToken);
    assert.notEqual(refreshBody.refreshToken, registerBody.refreshToken);

    const logoutRes = await fastify.inject({
      method: 'POST',
      url: '/auth/logout',
      payload: {
        refreshToken: refreshBody.refreshToken,
      },
    });

    assert.equal(logoutRes.statusCode, 200);

    const meAfterLogoutRes = await fastify.inject({
      method: 'GET',
      url: '/auth/me',
      headers: {
        authorization: `Bearer ${refreshBody.accessToken}`,
      },
    });

    assert.equal(meAfterLogoutRes.statusCode, 401);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});

test('invite login endpoint is deprecated', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  try {
    const res = await fastify.inject({
      method: 'POST',
      url: '/auth/invite-login',
      payload: {
        inviteCode: 'ABCD2345',
      },
    });

    assert.equal(res.statusCode, 410);
  } finally {
    await fastify.close();
  }
});

test('admin invite generation rejects missing admin key', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const res = await fastify.inject({
      method: 'POST',
      url: '/admin/invite-codes',
      payload: { count: 1 },
    });

    assert.equal(res.statusCode, 401);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

    await fastify.close();
  }
});
