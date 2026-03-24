import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';

test('POST /contexts/:id/revise rewrites the latest result with a preset instruction', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);

  const createRes = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      childId: '可可',
      text: '今天月亮追着我跑',
    },
  });

  assert.equal(createRes.statusCode, 200);
  const created = createRes.json();

  const reviseRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/revise`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      instruction: '不要那么吓人，改得更温柔一点。',
    },
  });

  assert.equal(reviseRes.statusCode, 200);
  const revised = reviseRes.json();
  assert.equal(revised.revisionApplied, true);
  assert.ok(revised.generatedId);

  const detail = await fastify.inject({
    method: 'GET',
    url: `/contexts/${created.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(detail.statusCode, 200);
  const detailBody = detail.json();
  assert.equal(detailBody.generatedItems.length >= 2, true);
  assert.equal(
    detailBody.messages.some(
      (message: { role: string; transcript: string | null }) =>
        message.role === 'system' && message.transcript === '不要那么吓人，改得更温柔一点。',
    ),
    true,
  );

  await fastify.close();
});
