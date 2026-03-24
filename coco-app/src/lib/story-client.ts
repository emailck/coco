import { appendDebugError, appendDebugLog } from './debug-log';

type StoryOutput = {
  title: string;
  sparkSummary: string;
  seedCard: {
    genre: string;
    protagonist: string;
    conflict: string;
    nextStep: string;
  };
  microStory: string;
  parentQuestions: string[];
  universeHints: {
    likelyAssetType: string;
    possibleTags: string[];
  };
};

export async function fetchStoryFromUpstream(baseUrl: string, apiKey: string, model: string, prompt: string) {
  appendDebugLog(`fetchStoryFromUpstream start model=${model}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You generate structured JSON for a children private universe creativity product.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.8,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    appendDebugLog(`fetchStoryFromUpstream status=${res.status}`);

    if (!res.ok) {
      return { ok: false as const, error: `upstream_status_${res.status}` };
    }

    const raw = await res.text();
    appendDebugLog(`fetchStoryFromUpstream rawLength=${raw.length}`);

    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content;

    if (!content) {
      return { ok: false as const, error: 'missing_content' };
    }

    const parsed = JSON.parse(content) as StoryOutput;
    if (!parsed.title || !parsed.microStory || !Array.isArray(parsed.parentQuestions) || !parsed.universeHints) {
      return { ok: false as const, error: 'invalid_payload' };
    }

    return { ok: true as const, data: parsed };
  } catch (error) {
    appendDebugError('fetchStoryFromUpstream exception:', error);
    return { ok: false as const, error: 'exception' };
  } finally {
    clearTimeout(timeout);
  }
}
