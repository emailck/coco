import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';

test('GET /health works', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const res = await fastify.inject({ method: 'GET', url: '/health' });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.json(), { ok: true });

  await fastify.close();
});

test('GET /contexts returns list', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);

  const res = await fastify.inject({
    method: 'GET',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body.contexts));

  await fastify.close();
});

test('POST /contexts creates a context', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);

  const res = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      childId: 'child-coco',
      text: '我不想死亡，我问爸爸太阳会不会死亡。爸爸说以后我们可以变成机器人就不怕死亡了。',
    },
  });

  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(body.contextId);
  assert.ok(body.title);

  const detail = await fastify.inject({
    method: 'GET',
    url: `/contexts/${body.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });
  assert.equal(detail.statusCode, 200);
  const detailBody = detail.json();
  assert.equal(detailBody.session.id, body.contextId);
  assert.ok(Array.isArray(detailBody.messages));
  assert.ok(Array.isArray(detailBody.generatedItems));

  await fastify.close();
});

test('protected routes reject missing auth', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const res = await fastify.inject({ method: 'GET', url: '/contexts' });
  assert.equal(res.statusCode, 401);

  await fastify.close();
});
