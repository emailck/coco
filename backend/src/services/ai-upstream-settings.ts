import type { StoryAiUpstreamConfig } from './session-config';
import { normalizeStoryAiUpstream } from './session-config';


function customAiUpstreamsAllowed() {
  return process.env.NODE_ENV !== 'production' || process.env.ALLOW_CUSTOM_AI_UPSTREAMS === 'true';
}

function isUnsafeHostname(hostname: string) {
  const normalized = hostname.toLowerCase();
  if (['localhost', '0.0.0.0', '127.0.0.1', '::1'].includes(normalized)) return true;
  if (normalized.endsWith('.local')) return true;
  if (/^127\./.test(normalized)) return true;
  if (/^10\./.test(normalized)) return true;
  if (/^192\.168\./.test(normalized)) return true;
  if (/^169\.254\./.test(normalized)) return true;
  const private172 = normalized.match(/^172\.(\d+)\./);
  return private172 ? Number(private172[1]) >= 16 && Number(private172[1]) <= 31 : false;
}

function sanitizeAiBaseUrl(value: string) {
  try {
    const url = new URL(value.trim().replace(/\/+$/, ''));
    if (url.protocol !== 'https:') return undefined;
    if (isUnsafeHostname(url.hostname)) return undefined;
    return url.toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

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
