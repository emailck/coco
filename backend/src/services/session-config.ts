export type StoryLengthMode = 'short' | 'medium' | 'long';

export type SessionStoryConfig = {
  systemPrompt?: string;
  style?: string;
  length?: StoryLengthMode;
};

export function normalizeSessionStoryConfig(value: unknown): SessionStoryConfig {
  if (!value || typeof value !== 'object') {
    return {};
  }

  const raw = value as Record<string, unknown>;
  const next: SessionStoryConfig = {};

  if (typeof raw.systemPrompt === 'string' && raw.systemPrompt.trim()) {
    next.systemPrompt = raw.systemPrompt.trim();
  }

  if (typeof raw.style === 'string' && raw.style.trim()) {
    next.style = raw.style.trim();
  }

  if (raw.length === 'short' || raw.length === 'medium' || raw.length === 'long') {
    next.length = raw.length;
  }

  return next;
}

export function mergeSessionStoryConfig(
  current: SessionStoryConfig,
  patch: Partial<SessionStoryConfig>,
): SessionStoryConfig {
  const next: SessionStoryConfig = {
    ...current,
  };

  if (Object.prototype.hasOwnProperty.call(patch, 'systemPrompt')) {
    next.systemPrompt = patch.systemPrompt?.trim() || undefined;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'style')) {
    next.style = patch.style?.trim() || undefined;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'length')) {
    next.length = patch.length;
  }

  return normalizeSessionStoryConfig(next);
}

export function formatSessionStoryConfig(config: SessionStoryConfig) {
  const pieces = [
    `style=${config.style || 'default'}`,
    `length=${config.length || 'medium'}`,
    `prompt=${config.systemPrompt ? 'custom' : 'default'}`,
  ];

  return pieces.join(', ');
}
