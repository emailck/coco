import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { transcribeAudioWithAzure } from '../../src/services/azure-transcription';
import { transcribeAudio } from '../../src/services/transcription';
import { withMockAzureTranscription, withMockLocalTranscription } from '../transcription-helper';

test('azure transcription script result can be selected with azure-first mode', async () => {
  await withMockAzureTranscription('小熊想把月亮装进水杯里。', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-audio-'));
    const audioPath = path.join(tempDir, 'audio.wav');
    await fs.writeFile(audioPath, 'fake-audio-content', 'utf8');

    try {
      const result = await transcribeAudio(audioPath);
      assert.equal(result.transcript, '小熊想把月亮装进水杯里。');
      assert.equal(result.status, 'success');
      assert.equal(result.provider, 'azure');
      assert.equal(result.mode, 'azure-first');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});

test('azure transcription is skipped when azure env is missing', async () => {
  const previousKey = process.env.AZURE_SPEECH_KEY;
  const previousSubscriptionKey = process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  const previousRegion = process.env.AZURE_SPEECH_REGION;

  delete process.env.AZURE_SPEECH_KEY;
  delete process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  delete process.env.AZURE_SPEECH_REGION;

  try {
    const result = await transcribeAudioWithAzure('missing.wav');
    assert.equal(result, null);
  } finally {
    if (previousKey === undefined) {
      delete process.env.AZURE_SPEECH_KEY;
    } else {
      process.env.AZURE_SPEECH_KEY = previousKey;
    }
    if (previousSubscriptionKey === undefined) {
      delete process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
    } else {
      process.env.AZURE_SPEECH_SUBSCRIPTION_KEY = previousSubscriptionKey;
    }
    if (previousRegion === undefined) {
      delete process.env.AZURE_SPEECH_REGION;
    } else {
      process.env.AZURE_SPEECH_REGION = previousRegion;
    }
  }
});

test('local-first falls through to azure before openai when local returns empty', async () => {
  await withMockLocalTranscription('', async () => {
    await withMockAzureTranscription('飞船在厨房里找到了星星盐。', async () => {
      process.env.TRANSCRIPTION_MODE = 'local-first';

      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-audio-'));
      const audioPath = path.join(tempDir, 'audio.wav');
      await fs.writeFile(audioPath, 'fake-audio-content', 'utf8');

      try {
        const result = await transcribeAudio(audioPath);
        assert.equal(result.transcript, '飞船在厨房里找到了星星盐。');
        assert.equal(result.provider, 'azure');
        assert.equal(result.mode, 'local-first');
      } finally {
        await fs.rm(tempDir, { recursive: true, force: true });
      }
    });
  });
});
