import { spawn } from 'node:child_process';
import { logError, logInfo } from '../lib/logger';

export async function transcribeAudioLocally(savedPath: string): Promise<string | null> {
  const pythonCmd = process.env.LOCAL_WHISPER_PYTHON || 'python';
  const scriptPath = process.env.LOCAL_TRANSCRIBE_SCRIPT || 'scripts/local_transcribe.py';
  const parsedTimeout = Number(process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS || '60000');
  const timeoutMs = Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 60000;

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
      logError('local-transcription', 'local transcription timed out', { timeoutMs, scriptPath });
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
          logInfo('local-transcription', 'local transcription ok');
          finish(text);
          return;
        }
      }

      if (stderr.trim()) {
        logError('local-transcription', 'local transcription failed', stderr.trim());
      }
      finish(null);
    });

    child.on('error', (error) => {
      logError('local-transcription', 'spawn failed', error);
      finish(null);
    });
  });
}
