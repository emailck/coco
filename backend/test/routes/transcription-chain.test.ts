import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockOpenAITranscription } from '../transcription-helper';

test('audio upload route generates story when transcription API returns text', async () => {
  await withMockOpenAITranscription('操场下面住着一只会呼吸的龙。', async () => {
    const fastify = Fastify();
    await fastify.register(app);
    const auth = await createAuthenticatedUser(fastify);

    const res = await fastify.inject({
      method: 'POST',
      url: '/media/upload-audio',
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
      payload: {
        filename: 'idea-audio.txt',
        contentBase64: Buffer.from('fake-audio-content', 'utf8').toString('base64'),
        childId: 'child-audio-chain',
      },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.ok(body.contextId);
    assert.ok(body.messageId);
    assert.equal(body.transcript, '操场下面住着一只会呼吸的龙。');
    assert.equal(body.transcriptionStatus, 'success');
    assert.equal(body.transcriptionProvider, 'openai');
    assert.equal(body.transcriptionMode, 'openai-first');
    assert.ok(body.generatedId);
    assert.equal(body.storyStatus, 'generated');
    assert.equal(body.storyProvider, 'fallback');

    const detailRes = await fastify.inject({
      method: 'GET',
      url: `/contexts/${body.contextId}`,
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
    });

    assert.equal(detailRes.statusCode, 200);
    const detail = detailRes.json();
    assert.equal(detail.messages.length >= 1, true);
    assert.equal(detail.generatedItems.length >= 1, true);
    assert.equal(detail.messages[0].type, 'audio');
    assert.equal(detail.messages[0].transcript, '操场下面住着一只会呼吸的龙。');

    await fastify.close();
  });
});
