import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockOpenAITranscription } from '../transcription-helper';

test('POST /media/upload-audio stores file and reports unavailable transcription cleanly', async () => {
  await withMockOpenAITranscription('', async () => {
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
        childId: 'child-audio',
      },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.ok, true);
    assert.equal(body.savedPath, undefined);
    assert.ok(body.contextId);
    assert.ok(body.messageId);
    assert.equal(body.generatedId, null);
    assert.equal(body.transcript, null);
    assert.equal(body.transcriptionStatus, 'unavailable');
    assert.equal(body.transcriptionProvider, null);
    assert.equal(body.transcriptionMode, 'openai-first');
    assert.equal(body.storyStatus, 'skipped');
    assert.equal(body.storyProvider, null);

    await fastify.close();
  });
});

test('POST /media/upload-image stores an image message for later story generation', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);

  const uploadRes = await fastify.inject({
    method: 'POST',
    url: '/media/upload-image',
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
    payload: {
      filename: 'story-photo.jpg',
      mimeType: 'image/jpeg',
      contentBase64: Buffer.from('fake-image-content', 'utf8').toString('base64'),
      childId: 'child-photo',
    },
  });

  assert.equal(uploadRes.statusCode, 200);
  const uploaded = uploadRes.json();
  assert.ok(uploaded.contextId);
  assert.ok(uploaded.messageId);

  const detailRes = await fastify.inject({
    method: 'GET',
    url: `/contexts/${uploaded.contextId}`,
    headers: {
      authorization: `Bearer ${auth.token}`,
    },
  });

  assert.equal(detailRes.statusCode, 200);
  const detail = detailRes.json();
  const imageMessage = detail.messages.find((message: { id: string }) => message.id === uploaded.messageId);
  assert.equal(imageMessage.type, 'image');
  assert.equal(imageMessage.rawText, 'image/jpeg');

  await fastify.close();
});
