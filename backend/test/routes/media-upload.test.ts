import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockLocalTranscription } from '../transcription-helper';

test('POST /media/upload-audio stores file and reports unavailable transcription cleanly', async () => {
  await withMockLocalTranscription('', async () => {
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
    assert.ok(body.savedPath);
    assert.ok(body.contextId);
    assert.ok(body.messageId);
    assert.equal(body.generatedId, null);
    assert.equal(body.transcript, null);
    assert.equal(body.transcriptionStatus, 'unavailable');
    assert.equal(body.transcriptionProvider, null);
    assert.equal(body.transcriptionMode, 'local-first');
    assert.equal(body.storyStatus, 'skipped');
    assert.equal(body.storyProvider, null);

    await fastify.close();
  });
});
