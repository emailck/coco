import { logError, logInfo } from '../lib/logger';
import fs from 'node:fs/promises';
import path from 'node:path';

type OpenAITranscriptionResponse = {
  text?: string;
};

export async function transcribeAudioWithOpenAI(savedPath: string): Promise<string | null> {
  const baseUrl = (process.env.OPENAI_TRANSCRIPTION_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const apiKey = process.env.OPENAI_TRANSCRIPTION_API_KEY || process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_TRANSCRIPTION_MODEL || 'whisper-1';

  if (!apiKey) {
    logInfo('openai-transcription', 'missing env, skip upstream');
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TRANSCRIPTION_TIMEOUT_MS || 60000));

  try {
    const fileBuffer = await fs.readFile(savedPath);
    const fileName = path.basename(savedPath) || 'audio.bin';

    const form = new FormData();
    form.append('model', model);
    form.append('file', new Blob([fileBuffer]), fileName);
    const language = process.env.OPENAI_TRANSCRIPTION_LANGUAGE?.trim();
    if (language) form.append('language', language);

    logInfo('openai-transcription', 'calling upstream transcription', { model, fileName });

    const res = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: controller.signal,
    });

    logInfo('openai-transcription', 'upstream responded', { status: res.status });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      logError('openai-transcription', 'upstream not ok', { status: res.status, body: body.slice(0, 300) });
      return null;
    }

    const data = (await res.json()) as OpenAITranscriptionResponse;
    if (typeof data?.text === 'string' && data.text.trim()) {
      return data.text.trim();
    }

    return null;
  } catch (error) {
    logError('openai-transcription', 'upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
