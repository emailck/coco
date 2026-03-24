import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';

test('slash command can create a context config without generating a story', async () => {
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
      childId: '可可',
      text: '/style 温柔奇幻',
    },
  });

  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.commandApplied, true);
  assert.equal(body.generatedId, null);
  assert.equal(body.config.style, '温柔奇幻');

  const detail = await fastify.inject({
    method: 'GET',
    url: `/contexts/${body.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(detail.statusCode, 200);
  const detailBody = detail.json();
  assert.equal(detailBody.session.configJson.style, '温柔奇幻');
  assert.equal(detailBody.generatedItems.length, 0);
  assert.equal(detailBody.messages[0].role, 'system');

  await fastify.close();
});

test('slash commands update existing context config and /show reports current settings', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);

  const create = await fastify.inject({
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

  const created = create.json();

  const lengthRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/messages`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      text: '/length short',
    },
  });

  assert.equal(lengthRes.statusCode, 200);
  assert.equal(lengthRes.json().commandApplied, true);
  assert.equal(lengthRes.json().config.length, 'short');

  const promptRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/messages`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      text: '/prompt 多一些留白和夜色感',
    },
  });

  assert.equal(promptRes.statusCode, 200);
  assert.equal(promptRes.json().commandApplied, true);
  assert.equal(promptRes.json().config.systemPrompt, '多一些留白和夜色感');

  const showRes = await fastify.inject({
    method: 'POST',
    url: `/contexts/${created.contextId}/messages`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      text: '/show',
    },
  });

  assert.equal(showRes.statusCode, 200);
  assert.equal(showRes.json().commandApplied, true);

  const detail = await fastify.inject({
    method: 'GET',
    url: `/contexts/${created.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  const detailBody = detail.json();
  assert.equal(detailBody.session.configJson.length, 'short');
  assert.equal(detailBody.session.configJson.systemPrompt, '多一些留白和夜色感');
  assert.equal(detailBody.messages.some((message: { transcript: string }) => message.transcript.includes('当前生成设置')), true);

  await fastify.close();
});
