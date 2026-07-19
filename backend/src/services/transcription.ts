import { logInfo } from '../lib/logger';
import { transcribeAudioWithAzure } from './azure-transcription';
import { transcribeAudioWithOpenAI } from './openai-transcription';

export type TranscriptionProvider = 'openai' | 'azure';
export type TranscriptionMode = 'openai-first' | 'azure-first';
export type TranscriptionStatus = 'success' | 'unavailable';

type ProviderAttempt = {
  provider: TranscriptionProvider;
  transcribe: (savedPath: string) => Promise<string | null>;
};

export function hasConfiguredTranscriptionApi() {
  const isConfigured = (value: string | undefined) => Boolean(value?.trim() && value.trim() !== 'replace-me');
  const hasOpenAI = isConfigured(process.env.OPENAI_TRANSCRIPTION_API_KEY) || isConfigured(process.env.OPENAI_API_KEY);
  const hasAzure = Boolean(
    (isConfigured(process.env.AZURE_SPEECH_KEY) || isConfigured(process.env.AZURE_SPEECH_SUBSCRIPTION_KEY)) &&
    process.env.AZURE_SPEECH_REGION?.trim(),
  );
  return hasOpenAI || hasAzure;
}

export type TranscriptionResult = {
  transcript: string | null;
  provider: TranscriptionProvider | null;
  status: TranscriptionStatus;
  mode: TranscriptionMode;
};

function successResult(
  transcript: string,
  provider: TranscriptionProvider,
  mode: TranscriptionMode,
): TranscriptionResult {
  return {
    transcript,
    provider,
    status: 'success',
    mode,
  };
}

function unavailableResult(mode: TranscriptionMode): TranscriptionResult {
  return {
    transcript: null,
    provider: null,
    status: 'unavailable',
    mode,
  };
}

function getTranscriptionMode(): TranscriptionMode {
  if (process.env.TRANSCRIPTION_MODE === 'azure-first') {
    return 'azure-first';
  }

  return 'openai-first';
}

function getProviderAttempts(mode: TranscriptionMode): ProviderAttempt[] {
  if (mode === 'openai-first') {
    return [
      { provider: 'openai', transcribe: transcribeAudioWithOpenAI },
      { provider: 'azure', transcribe: transcribeAudioWithAzure },
    ];
  }

  return [
    { provider: 'azure', transcribe: transcribeAudioWithAzure },
    { provider: 'openai', transcribe: transcribeAudioWithOpenAI },
  ];
}

export async function transcribeAudio(savedPath: string): Promise<TranscriptionResult> {
  const mode = getTranscriptionMode();

  for (const attempt of getProviderAttempts(mode)) {
    const transcript = await attempt.transcribe(savedPath);
    if (transcript) {
      logInfo('transcription', `using ${attempt.provider} transcription result`);
      return successResult(transcript, attempt.provider, mode);
    }
  }

  logInfo('transcription', 'no transcription result');
  return unavailableResult(mode);
}
