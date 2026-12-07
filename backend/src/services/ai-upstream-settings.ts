import type { StoryAiUpstreamConfig } from './session-config';
import { customAiUpstreamsAllowed, normalizeStoryAiUpstream, sanitizeAiBaseUrl } from './session-config';

export type StoredAiUpstreamPreference = {
  provider: 'default' | 'openai' | 'anthropic';
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

export const DEFAULT_AI_UPSTREAM_PREFERENCE: StoredAiUpstreamPreference = {
  provider: 'default',
};

export function normalizeStoredAiUpstreamPreference(value: unknown): StoredAiUpstreamPreference {
  if (!value || typeof value !== 'object') return DEFAULT_AI_UPSTREAM_PREFERENCE;

  if (!customAiUpstreamsAllowed()) return DEFAULT_AI_UPSTREAM_PREFERENCE;

  const raw = value as Record<string, unknown>;
  const provider = raw.provider === 'openai' || raw.provider === 'anthropic' ? raw.provider : 'default';
  const next: StoredAiUpstreamPreference = { provider };

  if (typeof raw.baseUrl === 'string' && raw.baseUrl.trim()) {
    next.baseUrl = sanitizeAiBaseUrl(raw.baseUrl);
  }

  if (typeof raw.apiKey === 'string' && raw.apiKey.trim()) {
    next.apiKey = raw.apiKey.trim();
  }

  if (typeof raw.model === 'string' && raw.model.trim()) {
    next.model = raw.model.trim();
  }

  if (provider === 'default') return DEFAULT_AI_UPSTREAM_PREFERENCE;
  return next;
}

export function toRuntimeAiUpstream(value: unknown): StoryAiUpstreamConfig | undefined {
  const normalized = normalizeStoredAiUpstreamPreference(value);
  if (normalized.provider === 'default') return undefined;
  return normalizeStoryAiUpstream(normalized);
}
