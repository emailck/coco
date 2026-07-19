import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockOpenAITranscription } from '../transcription-helper';

test('audio upload with adjust intent revises the latest generated result', async () => {
  await withMockOpenAITranscription('不要那么吓人，改得更温柔一点。', async () => {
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

    const beforeDetail = await fastify.inject({
      method: 'GET',
      url: `/contexts/${created.contextId}`,
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
    });
    const originalStory = beforeDetail.json().generatedItems[0];

    const adjustRes = await fastify.inject({
      method: 'POST',
      url: '/media/upload-audio',
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
      payload: {
        filename: 'adjust-audio.txt',
        contentBase64: Buffer.from('fake-audio-content', 'utf8').toString('base64'),
        childId: '可可',
        contextId: created.contextId,
        intent: 'adjust',
      },
    });

    assert.equal(adjustRes.statusCode, 200);
    const adjusted = adjustRes.json();
    assert.equal(adjusted.intent, 'adjust');
    assert.equal(adjusted.transcript, '不要那么吓人，改得更温柔一点。');
    assert.equal(adjusted.storyStatus, 'generated');
    assert.ok(adjusted.generatedId);

    const afterDetail = await fastify.inject({
      method: 'GET',
      url: `/contexts/${created.contextId}`,
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
    });

    const detail = afterDetail.json();
    assert.equal(detail.generatedItems.length >= 2, true);
    const latest = detail.generatedItems.at(-1);
    assert.ok(latest);
    assert.notEqual(latest.id, originalStory.id);
    assert.equal(
      detail.messages.some(
        (message: { type: string; transcript: string | null }) =>
          message.type === 'audio' && message.transcript === '不要那么吓人，改得更温柔一点。',
      ),
      true,
    );
  });
});

test('audio adjust intent requires an existing generated result', async () => {
  await withMockOpenAITranscription('改得更温柔一点。', async () => {
    const fastify = Fastify();
    await fastify.register(app);
    const auth = await createAuthenticatedUser(fastify);

    const commandRes = await fastify.inject({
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

    const commandBody = commandRes.json();
    assert.equal(commandBody.generatedId, null);

    const adjustRes = await fastify.inject({
      method: 'POST',
      url: '/media/upload-audio',
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
      payload: {
        filename: 'adjust-audio.txt',
        contentBase64: Buffer.from('fake-audio-content', 'utf8').toString('base64'),
        childId: '可可',
        contextId: commandBody.contextId,
        intent: 'adjust',
      },
    });

    assert.equal(adjustRes.statusCode, 400);
    assert.equal(adjustRes.json().error, 'no_generated_item_to_adjust');
  });
});
