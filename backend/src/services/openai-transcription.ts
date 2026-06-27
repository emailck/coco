import { logError, logInfo } from '../lib/logger';

type OpenAITranscriptionResponse = {
  text?: string;
};

export async function transcribeAudioWithOpenAI(savedPath: string): Promise<string | null> {
  const baseUrl = process.env.OPENAI_TRANSCRIPTION_BASE_URL || process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_TRANSCRIPTION_MODEL || 'whisper-1';

  if (!baseUrl || !apiKey) {
    logInfo('openai-transcription', 'missing env, skip upstream');
    return null;
  }

  try {
    const fileBuffer = await import('node:fs/promises').then((fs) => fs.readFile(savedPath));
    const fileName = savedPath.split(/[/\\]/).pop() || 'audio.bin';

    const form = new FormData();
    form.append('model', model);
    form.append('file', new Blob([fileBuffer]), fileName);

    logInfo('openai-transcription', 'calling upstream transcription', { model, fileName });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TRANSCRIPTION_TIMEOUT_MS || 60000));

    const res = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: form,
      signal: controller.signal,
    });

    clearTimeout(timeout);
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
  }
}
