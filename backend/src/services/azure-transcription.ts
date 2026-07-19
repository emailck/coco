import fs from 'node:fs/promises';
import path from 'node:path';
import { logError, logInfo } from '../lib/logger';

type AzureFastTranscriptionResponse = {
  combinedPhrases?: Array<{ text?: string }>;
  phrases?: Array<{ text?: string }>;
};

function getAzureTranscriptionTimeoutMs() {
  const parsedTimeout = Number(process.env.AZURE_TRANSCRIPTION_TIMEOUT_MS || '150000');
  return Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 150000;
}

function hasAzureSpeechConfig() {
  const key = process.env.AZURE_SPEECH_KEY || process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  return Boolean(key && process.env.AZURE_SPEECH_REGION);
}

function getAzureTranscriptionUrl() {
  const region = process.env.AZURE_SPEECH_REGION?.trim();
  const baseUrl = (process.env.AZURE_SPEECH_ENDPOINT?.trim() || `https://${region}.api.cognitive.microsoft.com`).replace(/\/+$/, '');
  const apiVersion = process.env.AZURE_SPEECH_API_VERSION?.trim() || '2024-11-15';

  if (baseUrl.includes('/speechtotext/transcriptions:transcribe')) {
    const url = new URL(baseUrl);
    if (!url.searchParams.has('api-version')) url.searchParams.set('api-version', apiVersion);
    return url.toString();
  }

  return `${baseUrl}/speechtotext/transcriptions:transcribe?api-version=${encodeURIComponent(apiVersion)}`;
}

export async function transcribeAudioWithAzure(savedPath: string): Promise<string | null> {
  if (!hasAzureSpeechConfig()) {
    logInfo('azure-transcription', 'missing env, skip azure speech');
    return null;
  }

  const key = process.env.AZURE_SPEECH_KEY || process.env.AZURE_SPEECH_SUBSCRIPTION_KEY;
  const language = process.env.AZURE_SPEECH_LANGUAGE?.trim() || 'zh-CN';
  const timeoutMs = getAzureTranscriptionTimeoutMs();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const fileBuffer = await fs.readFile(savedPath);
    const fileName = path.basename(savedPath) || 'audio.bin';
    const form = new FormData();
    form.append('audio', new Blob([fileBuffer]), fileName);
    form.append('definition', JSON.stringify({ locales: [language] }));

    logInfo('azure-transcription', 'calling fast transcription api', { fileName, language });
    const res = await fetch(getAzureTranscriptionUrl(), {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key as string,
      },
      body: form,
      signal: controller.signal,
    });

    logInfo('azure-transcription', 'upstream responded', { status: res.status });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      logError('azure-transcription', 'upstream not ok', { status: res.status, body: body.slice(0, 300) });
      return null;
    }

    const data = (await res.json()) as AzureFastTranscriptionResponse;
    const combined = data.combinedPhrases?.map((item) => item.text?.trim()).filter(Boolean).join(' ').trim();
    if (combined) return combined;

    const phrases = data.phrases?.map((item) => item.text?.trim()).filter(Boolean).join(' ').trim();
    return phrases || null;
  } catch (error) {
    logError('azure-transcription', 'upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
