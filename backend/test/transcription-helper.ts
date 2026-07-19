import { createServer, type Server } from 'node:http';

type EnvKey =
  | 'OPENAI_BASE_URL'
  | 'OPENAI_API_KEY'
  | 'OPENAI_TRANSCRIPTION_BASE_URL'
  | 'OPENAI_TRANSCRIPTION_API_KEY'
  | 'OPENAI_TRANSCRIPTION_MODEL'
  | 'AZURE_SPEECH_KEY'
  | 'AZURE_SPEECH_SUBSCRIPTION_KEY'
  | 'AZURE_SPEECH_REGION'
  | 'AZURE_SPEECH_ENDPOINT'
  | 'AZURE_SPEECH_API_VERSION'
  | 'TRANSCRIPTION_MODE';

const ENV_KEYS: EnvKey[] = [
  'OPENAI_BASE_URL',
  'OPENAI_API_KEY',
  'OPENAI_TRANSCRIPTION_BASE_URL',
  'OPENAI_TRANSCRIPTION_API_KEY',
  'OPENAI_TRANSCRIPTION_MODEL',
  'AZURE_SPEECH_KEY',
  'AZURE_SPEECH_SUBSCRIPTION_KEY',
  'AZURE_SPEECH_REGION',
  'AZURE_SPEECH_ENDPOINT',
  'AZURE_SPEECH_API_VERSION',
  'TRANSCRIPTION_MODE',
];

type MockApiOptions = {
  openai?: string;
  azure?: string;
  mode?: 'openai-first' | 'azure-first';
};

function restoreEnv(previousEnv: Map<EnvKey, string | undefined>) {
  for (const key of ENV_KEYS) {
    const value = previousEnv.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function snapshotEnv() {
  const previousEnv = new Map<EnvKey, string | undefined>();
  for (const key of ENV_KEYS) previousEnv.set(key, process.env[key]);
  return previousEnv;
}

async function startJsonServer(body: unknown) {
  const server = createServer((request, response) => {
    request.resume();
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('mock_server_address_unavailable');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function closeServer(server: Server) {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

export async function withMockApiTranscription(options: MockApiOptions, run: () => Promise<void>) {
  const previousEnv = snapshotEnv();
  const servers: Server[] = [];

  for (const key of ENV_KEYS) delete process.env[key];
  process.env.TRANSCRIPTION_MODE = options.mode || 'openai-first';

  try {
    if (options.openai !== undefined) {
      const mock = await startJsonServer({ text: options.openai });
      servers.push(mock.server);
      process.env.OPENAI_TRANSCRIPTION_BASE_URL = mock.baseUrl;
      process.env.OPENAI_TRANSCRIPTION_API_KEY = 'test-openai-key';
      process.env.OPENAI_TRANSCRIPTION_MODEL = 'test-transcription-model';
    }

    if (options.azure !== undefined) {
      const mock = await startJsonServer({ combinedPhrases: options.azure ? [{ text: options.azure }] : [] });
      servers.push(mock.server);
      process.env.AZURE_SPEECH_KEY = 'test-azure-key';
      process.env.AZURE_SPEECH_REGION = 'test-region';
      process.env.AZURE_SPEECH_ENDPOINT = mock.baseUrl;
    }

    await run();
  } finally {
    restoreEnv(previousEnv);
    await Promise.all(servers.map(closeServer));
  }
}

export async function withMockOpenAITranscription(output: string, run: () => Promise<void>) {
  await withMockApiTranscription({ openai: output, mode: 'openai-first' }, run);
}

export async function withMockAzureTranscription(output: string, run: () => Promise<void>) {
  await withMockApiTranscription({ azure: output, mode: 'azure-first' }, run);
}
