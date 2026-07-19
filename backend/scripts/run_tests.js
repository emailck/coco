const path = require('node:path');
const { spawn } = require('node:child_process');

const testEnv = {
  ...process.env,
  NODE_ENV: 'test',
  OPENAI_API_KEY: '',
  OPENAI_TRANSCRIPTION_API_KEY: '',
  ANTHROPIC_API_KEY: '',
  CLAUDE_API_KEY: '',
  AZURE_SPEECH_KEY: '',
  AZURE_SPEECH_SUBSCRIPTION_KEY: '',
  MIMO_API_KEY: '',
  TTS_API_KEY: '',
};

const child = spawn(
  process.execPath,
  ['--test', '--test-concurrency=1'],
  {
    cwd: path.resolve(process.cwd(), '.test-dist'),
    env: testEnv,
    stdio: 'inherit',
  },
);

child.once('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.once('close', (code) => {
  process.exitCode = code ?? 1;
});
