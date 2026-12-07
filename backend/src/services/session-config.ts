export type StoryLengthMode = 'short' | 'medium' | 'long';
export type StoryAiProvider = 'openai' | 'anthropic';

export type StoryAiUpstreamConfig = {
  provider?: StoryAiProvider;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

export type SessionStoryContextTurn = {
  role: 'child' | 'parent' | 'system' | 'assistant';
  text: string;
};

export type StoryReferenceImage = {
  path: string;
  mimeType?: string;
};

/** 生产环境默认禁止账号/请求级自定义 AI 上游，需显式开启 ALLOW_CUSTOM_AI_UPSTREAMS */
export function customAiUpstreamsAllowed() {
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

/** 自定义上游只接受 HTTPS 且非本机/内网地址，防止 SSRF；不合法时返回 undefined */
export function sanitizeAiBaseUrl(value: string) {
  try {
    const url = new URL(value.trim().replace(/\/+$/, ''));
    if (url.protocol !== 'https:') return undefined;
    if (isUnsafeHostname(url.hostname)) return undefined;
    return url.toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

export type SessionStoryConfig = {
  systemPrompt?: string;
  style?: string;
  length?: StoryLengthMode;
  contextTurns?: SessionStoryContextTurn[];
  referenceImages?: StoryReferenceImage[];
  aiUpstream?: StoryAiUpstreamConfig;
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

  if (Array.isArray(raw.referenceImages)) {
    const images = raw.referenceImages
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const image = item as Record<string, unknown>;
        const imagePath = typeof image.path === 'string' ? image.path.trim() : '';
        if (!imagePath) return null;
        const mimeType = typeof image.mimeType === 'string' && image.mimeType.trim() ? image.mimeType.trim() : undefined;
        return mimeType ? { path: imagePath, mimeType } : { path: imagePath };
      })
      .filter((item): item is StoryReferenceImage => item !== null);

    if (images.length > 0) {
      next.referenceImages = images.slice(-3);
    }
  }

  if (Array.isArray(raw.contextTurns)) {
    const turns = raw.contextTurns
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const turn = item as Record<string, unknown>;
        const role = turn.role === 'child' || turn.role === 'parent' || turn.role === 'system' || turn.role === 'assistant' ? turn.role : null;
        const text = typeof turn.text === 'string' ? turn.text.trim() : '';
        return role && text ? { role, text } : null;
      })
      .filter((item): item is SessionStoryContextTurn => Boolean(item));

    if (turns.length > 0) {
      next.contextTurns = turns;
    }
  }

  return next;
}

export function normalizeStoryAiUpstream(value: unknown): StoryAiUpstreamConfig | undefined {
  if (!customAiUpstreamsAllowed()) {
    return undefined;
  }

  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const raw = value as Record<string, unknown>;
  const next: StoryAiUpstreamConfig = {};

  if (raw.provider === 'openai' || raw.provider === 'anthropic') {
    next.provider = raw.provider;
  }

  if (typeof raw.baseUrl === 'string' && raw.baseUrl.trim()) {
    next.baseUrl = sanitizeAiBaseUrl(raw.baseUrl);
  }

  if (typeof raw.apiKey === 'string' && raw.apiKey.trim()) {
    next.apiKey = raw.apiKey.trim();
  }

  if (typeof raw.model === 'string' && raw.model.trim()) {
    next.model = raw.model.trim();
  }

  return next.provider || next.baseUrl || next.apiKey || next.model ? next : undefined;
}

export function withRuntimeAiUpstream(config: SessionStoryConfig, value: unknown): SessionStoryConfig {
  const aiUpstream = normalizeStoryAiUpstream(value);
  return aiUpstream ? { ...config, aiUpstream } : config;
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

  if (Object.prototype.hasOwnProperty.call(patch, 'contextTurns')) {
    next.contextTurns = patch.contextTurns;
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'referenceImages')) {
    next.referenceImages = patch.referenceImages;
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
