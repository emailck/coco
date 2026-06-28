import { logInfo } from '../lib/logger';
import { transcribeAudioWithAzure } from './azure-transcription';
import { transcribeAudioLocally } from './local-transcription';
import { transcribeAudioWithOpenAI } from './openai-transcription';

export type TranscriptionProvider = 'local' | 'openai' | 'azure';
export type TranscriptionMode = 'local-first' | 'openai-first' | 'azure-first';
export type TranscriptionStatus = 'success' | 'unavailable';

type ProviderAttempt = {
  provider: TranscriptionProvider;
  transcribe: (savedPath: string) => Promise<string | null>;
};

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
  if (process.env.TRANSCRIPTION_MODE === 'openai-first') {
    return 'openai-first';
  }

  if (process.env.TRANSCRIPTION_MODE === 'azure-first') {
    return 'azure-first';
  }

  return 'local-first';
}

function getProviderAttempts(mode: TranscriptionMode): ProviderAttempt[] {
  if (mode === 'openai-first') {
    return [
      { provider: 'openai', transcribe: transcribeAudioWithOpenAI },
      { provider: 'azure', transcribe: transcribeAudioWithAzure },
      { provider: 'local', transcribe: transcribeAudioLocally },
    ];
  }

  if (mode === 'azure-first') {
    return [
      { provider: 'azure', transcribe: transcribeAudioWithAzure },
      { provider: 'local', transcribe: transcribeAudioLocally },
      { provider: 'openai', transcribe: transcribeAudioWithOpenAI },
    ];
  }

  return [
    { provider: 'local', transcribe: transcribeAudioLocally },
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
