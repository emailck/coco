import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { transcribeAudioLocally } from '../../src/services/local-transcription';

test('local transcription returns null after timeout instead of hanging', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-local-timeout-'));
  const audioPath = path.join(tempDir, 'audio.txt');
  const scriptPath = path.join(tempDir, 'stall.js');

  await fs.writeFile(audioPath, 'fake-audio-content', 'utf8');
  await fs.writeFile(scriptPath, 'setTimeout(() => {}, 10 * 60 * 1000);', 'utf8');

  const previousPython = process.env.LOCAL_WHISPER_PYTHON;
  const previousScript = process.env.LOCAL_TRANSCRIBE_SCRIPT;
  const previousTimeout = process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS;

  process.env.LOCAL_WHISPER_PYTHON = process.execPath;
  process.env.LOCAL_TRANSCRIBE_SCRIPT = scriptPath;
  process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS = '50';

  try {
    const startedAt = Date.now();
    const result = await transcribeAudioLocally(audioPath);
    const durationMs = Date.now() - startedAt;

    assert.equal(result, null);
    assert.ok(durationMs < 5000);
  } finally {
    if (previousPython === undefined) {
      delete process.env.LOCAL_WHISPER_PYTHON;
    } else {
      process.env.LOCAL_WHISPER_PYTHON = previousPython;
    }

    if (previousScript === undefined) {
      delete process.env.LOCAL_TRANSCRIBE_SCRIPT;
    } else {
      process.env.LOCAL_TRANSCRIBE_SCRIPT = previousScript;
    }

    if (previousTimeout === undefined) {
      delete process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS;
    } else {
      process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS = previousTimeout;
    }

    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
