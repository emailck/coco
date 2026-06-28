export type StoredStoryPreference = {
  style?: string;
  length?: 'short' | 'medium' | 'long';
  systemPrompt?: string;
};

export const STORY_STYLE_OPTIONS = ['童话', '奇幻冒险', '科幻启蒙', '科普', '动物朋友', '生活成长', '温柔睡前'] as const;

export function normalizeStoredStoryPreference(value: unknown): StoredStoryPreference {
  if (!value || typeof value !== 'object') return {};
  const raw = value as Record<string, unknown>;
  const next: StoredStoryPreference = {};

  if (typeof raw.style === 'string') {
    const style = raw.style.trim();
    if (style && style.length <= 40) next.style = style;
  }

  if (raw.length === 'short' || raw.length === 'medium' || raw.length === 'long') {
    next.length = raw.length;
  }

  if (typeof raw.systemPrompt === 'string') {
    const systemPrompt = raw.systemPrompt.trim();
    if (systemPrompt && systemPrompt.length <= 500) next.systemPrompt = systemPrompt;
  }

  return next;
}
