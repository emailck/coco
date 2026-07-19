import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import healthRoute from '../../src/routes/health';
import { evaluateReadiness } from '../../src/services/readiness';
import { hasConfiguredTranscriptionApi } from '../../src/services/transcription';

const TRANSCRIPTION_ENV_KEYS = [
  'OPENAI_TRANSCRIPTION_API_KEY',
  'OPENAI_API_KEY',
  'AZURE_SPEECH_KEY',
  'AZURE_SPEECH_SUBSCRIPTION_KEY',
  'AZURE_SPEECH_REGION',
] as const;

async function withTranscriptionEnv(values: Partial<Record<(typeof TRANSCRIPTION_ENV_KEYS)[number], string>>, run: () => void) {
  const previous = new Map(TRANSCRIPTION_ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of TRANSCRIPTION_ENV_KEYS) delete process.env[key];
  Object.assign(process.env, values);
  try {
    run();
  } finally {
    for (const key of TRANSCRIPTION_ENV_KEYS) {
      const value = previous.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('transcription readiness rejects placeholders and accepts configured OpenAI or Azure credentials', async () => {
  await withTranscriptionEnv({ OPENAI_TRANSCRIPTION_API_KEY: ' replace-me ' }, () => {
    assert.equal(hasConfiguredTranscriptionApi(), false);
  });
  await withTranscriptionEnv({ OPENAI_TRANSCRIPTION_API_KEY: 'openai-test-key' }, () => {
    assert.equal(hasConfiguredTranscriptionApi(), true);
  });
  await withTranscriptionEnv({ AZURE_SPEECH_KEY: 'azure-test-key', AZURE_SPEECH_REGION: 'westus2' }, () => {
    assert.equal(hasConfiguredTranscriptionApi(), true);
  });
  await withTranscriptionEnv({ AZURE_SPEECH_KEY: 'azure-test-key', AZURE_SPEECH_REGION: '  ' }, () => {
    assert.equal(hasConfiguredTranscriptionApi(), false);
  });
});

test('readiness evaluator reports every failed dependency without short-circuiting', async () => {
  const calls: string[] = [];
  const result = await evaluateReadiness({
    checkDatabase: async () => {
      calls.push('database');
      throw new Error('database unavailable');
    },
    checkStorage: async () => {
      calls.push('storage');
      throw new Error('storage unavailable');
    },
    hasTranscriptionApi: () => {
      calls.push('transcription');
      return false;
    },
  });

  assert.deepEqual(calls, ['database', 'storage', 'transcription']);
  assert.deepEqual(result, { ok: false, failed: ['database', 'storage', 'transcription'] });
});

test('GET /ready returns 200 when all readiness checks pass', async () => {
  const fastify = Fastify();
  await fastify.register(healthRoute, {
    readinessCheck: async () => ({ ok: true, failed: [] }),
  });

  const response = await fastify.inject({ method: 'GET', url: '/ready' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { ok: true });
  await fastify.close();
});

test('GET /ready returns generic 503 without exposing failed dependency details', async () => {
  const fastify = Fastify();
  await fastify.register(healthRoute, {
    readinessCheck: async () => ({ ok: false, failed: ['database', 'storage'] }),
  });

  const response = await fastify.inject({ method: 'GET', url: '/ready' });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { ok: false });
  assert.equal(response.payload.includes('database'), false);
  await fastify.close();
});
