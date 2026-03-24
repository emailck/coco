import { logInfo } from '../lib/logger';
import { transcribeAudioLocally } from './local-transcription';
import { transcribeAudioWithOpenAI } from './openai-transcription';

export type TranscriptionProvider = 'local' | 'openai';
export type TranscriptionMode = 'local-first' | 'openai-first';
export type TranscriptionStatus = 'success' | 'unavailable';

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

export async function transcribeAudio(savedPath: string): Promise<TranscriptionResult> {
  const localFirst = process.env.TRANSCRIPTION_MODE !== 'openai-first';
  const mode: TranscriptionMode = localFirst ? 'local-first' : 'openai-first';

  if (localFirst) {
    const local = await transcribeAudioLocally(savedPath);
    if (local) {
      logInfo('transcription', 'using local transcription result');
      return successResult(local, 'local', mode);
    }

    const upstream = await transcribeAudioWithOpenAI(savedPath);
    if (upstream) {
      logInfo('transcription', 'using openai transcription result');
      return successResult(upstream, 'openai', mode);
    }

    logInfo('transcription', 'no transcription result');
    return unavailableResult(mode);
  }

  const upstream = await transcribeAudioWithOpenAI(savedPath);
  if (upstream) {
    logInfo('transcription', 'using openai transcription result');
    return successResult(upstream, 'openai', mode);
  }

  const local = await transcribeAudioLocally(savedPath);
  if (local) {
    logInfo('transcription', 'using local transcription result');
    return successResult(local, 'local', mode);
  }

  logInfo('transcription', 'no transcription result');
  return unavailableResult(mode);
}
