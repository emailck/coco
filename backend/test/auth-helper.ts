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

    const registerRes = await fastify.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        inviteCode,
        displayName: options?.displayName || `tester-${randomUUID().slice(0, 8)}`,
        account: `tester_${randomUUID().slice(0, 8)}`,
        password: 'password123',
      },
    });

    assert.equal(registerRes.statusCode, 200);
    const registerBody = registerRes.json();
    assert.ok(registerBody.accessToken);
    assert.ok(registerBody.refreshToken);
    assert.ok(registerBody.user?.id);

    return {
      token: registerBody.accessToken as string,
      refreshToken: registerBody.refreshToken as string,
      user: registerBody.user as { id: string; displayName: string; account: string | null },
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
