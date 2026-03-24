import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';

test('POST /contexts/:id/messages appends message and generates item', async () => {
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
      childId: 'child-coco',
      text: '我觉得操场下面住着一只龙。',
    },
  });

  assert.equal(createRes.statusCode, 200);
  const created = createRes.json();

  const appendRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/messages`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      role: 'child',
      type: 'text',
      text: '它不是坏的，它在守着一个门。',
    },
  });

  assert.equal(appendRes.statusCode, 200);
  const appended = appendRes.json();
  assert.ok(appended.messageId);
  assert.ok(appended.generatedId);

  const detailRes = await fastify.inject({
    method: 'GET',
    url: `/contexts/${created.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(detailRes.statusCode, 200);
  const detail = detailRes.json();
  assert.equal(detail.messages.length >= 2, true);
  assert.equal(detail.generatedItems.length >= 2, true);

  await fastify.close();
});

test('POST /contexts/:id/add-to-universe and GET /universe/:childId work', async () => {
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
      childId: 'child-coco-universe',
      text: '我觉得操场下面住着一只龙。',
    },
  });

  assert.equal(createRes.statusCode, 200);
  const created = createRes.json();

  const addRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/add-to-universe`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(addRes.statusCode, 200);
  const added = addRes.json();
  assert.ok(added.assetId);
  assert.ok(added.title);

  const listRes = await fastify.inject({
    method: 'GET',
    url: '/universe/child-coco-universe',
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(listRes.statusCode, 200);
  const list = listRes.json();
  assert.ok(Array.isArray(list.assets));
  assert.equal(list.assets.length >= 1, true);

  await fastify.close();
});
