import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

type EnvKey =
  | 'LOCAL_WHISPER_PYTHON'
  | 'LOCAL_TRANSCRIBE_SCRIPT'
  | 'OPENAI_BASE_URL'
  | 'OPENAI_API_KEY'
  | 'TRANSCRIPTION_MODE';

const ENV_KEYS: EnvKey[] = [
  'LOCAL_WHISPER_PYTHON',
  'LOCAL_TRANSCRIBE_SCRIPT',
  'OPENAI_BASE_URL',
  'OPENAI_API_KEY',
  'TRANSCRIPTION_MODE',
];

export async function withMockLocalTranscription(output: string, run: () => Promise<void>) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coco-transcription-'));
  const scriptPath = path.join(tempDir, 'mock-local-transcribe.js');
  const source = output
    ? `process.stdout.write(${JSON.stringify(output)});`
    : '';

  await fs.writeFile(scriptPath, source, 'utf8');

  const previousEnv = new Map<EnvKey, string | undefined>();
  for (const key of ENV_KEYS) {
    previousEnv.set(key, process.env[key]);
  }

  process.env.LOCAL_WHISPER_PYTHON = process.execPath;
  process.env.LOCAL_TRANSCRIBE_SCRIPT = scriptPath;
  process.env.TRANSCRIPTION_MODE = 'local-first';
  delete process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;

  try {
    await run();
  } finally {
    for (const key of ENV_KEYS) {
      const value = previousEnv.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }

    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
