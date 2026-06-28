import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

type EnvKey =
  | 'LOCAL_WHISPER_PYTHON'
  | 'LOCAL_TRANSCRIBE_SCRIPT'
  | 'LOCAL_TRANSCRIPTION_WORKER'
  | 'OPENAI_BASE_URL'
  | 'OPENAI_API_KEY'
  | 'AZURE_SPEECH_KEY'
  | 'AZURE_SPEECH_SUBSCRIPTION_KEY'
  | 'AZURE_SPEECH_REGION'
  | 'AZURE_SPEECH_PYTHON'
  | 'AZURE_TRANSCRIBE_SCRIPT'
  | 'TRANSCRIPTION_MODE';

const ENV_KEYS: EnvKey[] = [
  'LOCAL_WHISPER_PYTHON',
  'LOCAL_TRANSCRIBE_SCRIPT',
  'LOCAL_TRANSCRIPTION_WORKER',
  'OPENAI_BASE_URL',
  'OPENAI_API_KEY',
  'AZURE_SPEECH_KEY',
  'AZURE_SPEECH_SUBSCRIPTION_KEY',
  'AZURE_SPEECH_REGION',
  'AZURE_SPEECH_PYTHON',
  'AZURE_TRANSCRIBE_SCRIPT',
  'TRANSCRIPTION_MODE',
];

function restoreEnv(previousEnv: Map<EnvKey, string | undefined>) {
  for (const key of ENV_KEYS) {
    const value = previousEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

function snapshotEnv() {
  const previousEnv = new Map<EnvKey, string | undefined>();
  for (const key of ENV_KEYS) {
    previousEnv.set(key, process.env[key]);
  }
  return previousEnv;
}

export async function withMockLocalTranscription(output: string, run: () => Promise<void>) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-transcription-'));
  const scriptPath = path.join(tempDir, 'mock-local-transcribe.js');
  const source = output
    ? `process.stdout.write(${JSON.stringify(output)});`
    : '';

  await fs.writeFile(scriptPath, source, 'utf8');

  const previousEnv = snapshotEnv();

  process.env.LOCAL_WHISPER_PYTHON = process.execPath;
  process.env.LOCAL_TRANSCRIBE_SCRIPT = scriptPath;
  process.env.LOCAL_TRANSCRIPTION_WORKER = 'false';
  process.env.TRANSCRIPTION_MODE = 'local-first';
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AZURE_SPEECH_KEY;
  delete process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  delete process.env.AZURE_SPEECH_REGION;
  delete process.env.AZURE_SPEECH_PYTHON;
  delete process.env.AZURE_TRANSCRIBE_SCRIPT;

  try {
    await run();
  } finally {
    restoreEnv(previousEnv);
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

export async function withMockAzureTranscription(output: string, run: () => Promise<void>) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-azure-transcription-'));
  const scriptPath = path.join(tempDir, 'mock-azure-transcribe.js');
  const source = output
    ? `process.stdout.write(${JSON.stringify(output)});`
    : '';

  await fs.writeFile(scriptPath, source, 'utf8');

  const previousEnv = snapshotEnv();

  process.env.TRANSCRIPTION_MODE = 'azure-first';
  process.env.AZURE_SPEECH_KEY = 'test-key';
  process.env.AZURE_SPEECH_REGION = 'westus2';
  process.env.AZURE_SPEECH_PYTHON = process.execPath;
  process.env.AZURE_TRANSCRIBE_SCRIPT = scriptPath;
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;

  try {
    await run();
  } finally {
    restoreEnv(previousEnv);
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
