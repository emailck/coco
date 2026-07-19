import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockOpenAITranscription } from '../transcription-helper';

test('contexts list is isolated per user and cross-user detail access is blocked', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const userA = await createAuthenticatedUser(fastify, { displayName: '用户A' });
  const userB = await createAuthenticatedUser(fastify, { displayName: '用户B' });

  const createRes = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
    payload: {
      childId: 'shared-child',
      text: '我觉得操场下面住着一只龙。',
    },
  });

  assert.equal(createRes.statusCode, 200);
  const created = createRes.json();

  const listA = await fastify.inject({
    method: 'GET',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
  });
  assert.equal(listA.statusCode, 200);
  assert.equal(listA.json().contexts.some((item: { id: string }) => item.id === created.contextId), true);

  const listB = await fastify.inject({
    method: 'GET',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
  });
  assert.equal(listB.statusCode, 200);
  assert.equal(listB.json().contexts.some((item: { id: string }) => item.id === created.contextId), false);

  const detailB = await fastify.inject({
    method: 'GET',
    url: `/contexts/${created.contextId}`,
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
  });
  assert.equal(detailB.statusCode, 404);

  await fastify.close();
});

test('cross-user writes to contexts and universe are blocked', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const userA = await createAuthenticatedUser(fastify, { displayName: '用户A-写入' });
  const userB = await createAuthenticatedUser(fastify, { displayName: '用户B-写入' });

  const createRes = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
    payload: {
      childId: 'child-private',
      text: '我觉得操场下面住着一只龙。',
    },
  });

  assert.equal(createRes.statusCode, 200);
  const created = createRes.json();

  const appendB = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/messages`,
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
    payload: {
      role: 'child',
      type: 'text',
      text: '别人不应该能续写这条线。',
    },
  });
  assert.equal(appendB.statusCode, 404);

  const universeB = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/add-to-universe`,
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
  });
  assert.equal(universeB.statusCode, 404);

  await fastify.close();
});

test('universe listing is isolated even when childId is the same across users', async () => {
  const fastify = Fastify();
  await fastify.register(app);

  const userA = await createAuthenticatedUser(fastify, { displayName: '用户A-宇宙' });
  const userB = await createAuthenticatedUser(fastify, { displayName: '用户B-宇宙' });

  const childId = 'same-child-id';

  const createA = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
    payload: {
      childId,
      text: '我觉得操场下面住着一只龙。',
    },
  });
  const createdA = createA.json();

  const addA = await fastify.inject({
    method: 'POST',
    url: `/contexts/${createdA.contextId}/add-to-universe`,
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
  });
  assert.equal(addA.statusCode, 200);

  const createB = await fastify.inject({
    method: 'POST',
    url: '/contexts',
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
    payload: {
      childId,
      text: '我觉得星球旁边有一只鲸鱼。',
    },
  });
  const createdB = createB.json();

  const addB = await fastify.inject({
    method: 'POST',
    url: `/contexts/${createdB.contextId}/add-to-universe`,
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
  });
  assert.equal(addB.statusCode, 200);

  const listA = await fastify.inject({
    method: 'GET',
    url: `/universe/${childId}`,
    headers: {
      authorization: `Bearer ${userA.token}`,
    },
  });
  const listB = await fastify.inject({
    method: 'GET',
    url: `/universe/${childId}`,
    headers: {
      authorization: `Bearer ${userB.token}`,
    },
  });

  assert.equal(listA.statusCode, 200);
  assert.equal(listB.statusCode, 200);
  assert.equal(listA.json().assets.length, 1);
  assert.equal(listB.json().assets.length, 1);
  assert.notEqual(listA.json().assets[0].id, listB.json().assets[0].id);

  await fastify.close();
});

test('cross-user audio upload into another user context is blocked', async () => {
  await withMockOpenAITranscription('别人不应该能把语音挂进这条线。', async () => {
    const fastify = Fastify();
    await fastify.register(app);

    const userA = await createAuthenticatedUser(fastify, { displayName: '用户A-音频' });
    const userB = await createAuthenticatedUser(fastify, { displayName: '用户B-音频' });

    const createRes = await fastify.inject({
      method: 'POST',
      url: '/contexts',
      headers: {
        authorization: `Bearer ${userA.token}`,
      },
      payload: {
        childId: 'audio-private',
        text: '这是用户A的创作线。',
      },
    });
    const created = createRes.json();

    const uploadB = await fastify.inject({
      method: 'POST',
      url: '/media/upload-audio',
      headers: {
        authorization: `Bearer ${userB.token}`,
      },
      payload: {
        filename: 'idea-audio.txt',
        contentBase64: Buffer.from('fake-audio-content', 'utf8').toString('base64'),
        childId: 'audio-private',
        contextId: created.contextId,
      },
    });

    assert.equal(uploadB.statusCode, 404);

    await fastify.close();
  });
});
