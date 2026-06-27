export type TtsResult = {
  status: 'success' | 'unavailable';
  provider: 'mimo' | null;
  audioBase64: string | null;
  format: string;
  voice: string;
  error?: string;
};

type MimoChatCompletionResponse = {
  choices?: Array<{
    message?: {
      audio?: {
        data?: string;
      };
    };
  }>;
  error?: unknown;
};

function trimForSpeech(text: string) {
  return text.replace(/\s+/g, ' ').trim().slice(0, Number(process.env.TTS_MAX_CHARS || 900));
}

export async function synthesizeSpeech(text: string): Promise<TtsResult> {
  const apiKey = process.env.MIMO_API_KEY || process.env.TTS_API_KEY;
  const baseUrl = (process.env.MIMO_BASE_URL || 'https://api.xiaomimimo.com/v1').replace(/\/+$/, '');
  const model = process.env.MIMO_TTS_MODEL || 'mimo-v2.5-tts';
  const voice = process.env.MIMO_TTS_VOICE || '冰糖';
  const format = process.env.MIMO_TTS_FORMAT || 'wav';
  const style = process.env.MIMO_TTS_STYLE || '用温柔、清晰、适合给孩子讲故事的中文语气朗读，语速稍慢，情绪自然。';
  const timeoutMs = Number(process.env.MIMO_TTS_TIMEOUT_MS || 60000);
  const content = trimForSpeech(text);

  if (!apiKey) {
    return { status: 'unavailable', provider: null, audioBase64: null, format, voice, error: 'missing_mimo_api_key' };
  }
  if (!content) {
    return { status: 'unavailable', provider: null, audioBase64: null, format, voice, error: 'empty_text' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'user', content: style },
          { role: 'assistant', content },
        ],
        audio: { format, voice },
      }),
      signal: controller.signal,
    });

    const raw = await response.text();
    if (!response.ok) {
      return { status: 'unavailable', provider: null, audioBase64: null, format, voice, error: `mimo_http_${response.status}:${raw.slice(0, 300)}` };
    }

    const data = JSON.parse(raw) as MimoChatCompletionResponse;
    const audioBase64 = data.choices?.[0]?.message?.audio?.data;
    if (!audioBase64) {
      return { status: 'unavailable', provider: null, audioBase64: null, format, voice, error: 'missing_audio_data' };
    }

    return { status: 'success', provider: 'mimo', audioBase64, format, voice };
  } catch (error) {
    return { status: 'unavailable', provider: null, audioBase64: null, format, voice, error: error instanceof Error ? error.message : 'unknown_error' };
  } finally {
    clearTimeout(timeout);
  }
}
