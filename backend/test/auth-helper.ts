import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export async function createAuthenticatedUser(fastify: FastifyInstance, options?: { displayName?: string; note?: string }) {
  const previousAdminKey = process.env.ADMIN_API_KEY;
  process.env.ADMIN_API_KEY = previousAdminKey || 'test-admin-key';

  try {
    const createInviteRes = await fastify.inject({
      method: 'POST',
      url: '/admin/invite-codes',
      headers: {
        'x-admin-key': process.env.ADMIN_API_KEY,
      },
      payload: {
        count: 1,
        note: options?.note || 'test-invite',
      },
    });

    assert.equal(createInviteRes.statusCode, 200);
    const createdInvite = createInviteRes.json();
    const inviteCode = createdInvite.inviteCodes[0]?.code;
    assert.ok(inviteCode);

    const loginRes = await fastify.inject({
      method: 'POST',
      url: '/auth/invite-login',
      payload: {
        inviteCode,
        displayName: options?.displayName || `tester-${randomUUID().slice(0, 8)}`,
      },
    });

    assert.equal(loginRes.statusCode, 200);
    const loginBody = loginRes.json();
    assert.ok(loginBody.token);
    assert.ok(loginBody.user?.id);

    return {
      token: loginBody.token as string,
      user: loginBody.user as { id: string; displayName: string },
      inviteCode: inviteCode as string,
    };
  } finally {
    if (previousAdminKey === undefined) {
      delete process.env.ADMIN_API_KEY;
    } else {
      process.env.ADMIN_API_KEY = previousAdminKey;
    }
  }
}
