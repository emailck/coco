import { spawn } from 'node:child_process';
import { logError, logInfo } from '../lib/logger';

function getAzureTranscriptionTimeoutMs() {
  const parsedTimeout = Number(process.env.AZURE_TRANSCRIPTION_TIMEOUT_MS || '150000');
  return Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 150000;
}

function hasAzureSpeechConfig() {
  const key = process.env.AZURE_SPEECH_KEY || process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  return Boolean(key && process.env.AZURE_SPEECH_REGION);
}

export async function transcribeAudioWithAzure(savedPath: string): Promise<string | null> {
  if (!hasAzureSpeechConfig()) {
    logInfo('azure-transcription', 'missing env, skip azure speech');
    return null;
  }

  const pythonCmd = process.env.AZURE_SPEECH_PYTHON || process.env.LOCAL_WHISPER_PYTHON || 'python';
  const scriptPath = process.env.AZURE_TRANSCRIBE_SCRIPT || 'scripts/azure_transcribe.py';
  const timeoutMs = getAzureTranscriptionTimeoutMs();

  return new Promise((resolve) => {
    const child = spawn(pythonCmd, [scriptPath, savedPath], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHONIOENCODING: process.env.PYTHONIOENCODING || 'utf-8',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (value: string | null) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      resolve(value);
    };

    const timeout = setTimeout(() => {
      logError('azure-transcription', 'azure transcription timed out', { timeoutMs, scriptPath });
      child.kill();
      finish(null);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('close', (code) => {
      if (code === 0) {
        const text = stdout.trim();
        if (text) {
          logInfo('azure-transcription', 'azure transcription ok');
          finish(text);
          return;
        }
      }

      if (stderr.trim()) {
        logError('azure-transcription', 'azure transcription failed', stderr.trim());
      }
      finish(null);
    });

    child.on('error', (error) => {
      logError('azure-transcription', 'spawn failed', error);
      finish(null);
    });
  });
}
