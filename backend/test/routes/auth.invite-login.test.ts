import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';

test('invite login registers a new user and can log in again with the same code', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const createInvite = await fastify.inject({
      method: 'POST',
      url: '/admin/invite-codes',
      headers: {
        'x-admin-key': process.env.ADMIN_API_KEY,
      },
      payload: {
        count: 1,
        note: 'auth-test',
      },
    });

    assert.equal(createInvite.statusCode, 200);
    const inviteBody = createInvite.json();
    const inviteCode = inviteBody.inviteCodes[0]?.code;
    assert.ok(inviteCode);

    const firstLogin = await fastify.inject({
      method: 'POST',
      url: '/auth/invite-login',
      payload: {
        inviteCode,
        displayName: '可可妈妈',
      },
    });

    assert.equal(firstLogin.statusCode, 200);
    const firstBody = firstLogin.json();
    assert.equal(firstBody.isNewUser, true);
    assert.ok(firstBody.token);
    assert.equal(firstBody.user.displayName, '可可妈妈');

    const secondLogin = await fastify.inject({
      method: 'POST',
      url: '/auth/invite-login',
      payload: {
        inviteCode,
      },
    });

    assert.equal(secondLogin.statusCode, 200);
    const secondBody = secondLogin.json();
    assert.equal(secondBody.isNewUser, false);
    assert.equal(secondBody.user.id, firstBody.user.id);

    const meRes = await fastify.inject({
      method: 'GET',
      url: '/auth/me',
      headers: {
        authorization: `Bearer ${secondBody.token}`,
      },
    });

    assert.equal(meRes.statusCode, 200);
    assert.equal(meRes.json().user.id, firstBody.user.id);
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }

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
