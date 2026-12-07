import { logError, logInfo } from '../lib/logger';
import { completeLlmText, extractJsonObject, resolveLlmUpstream, type LlmProvider } from './llm-client';
import type { SessionStoryConfig } from './session-config';
import type { StoryOutput } from './story-generator';
import { buildStoryJsonPrompt, buildStoryRevisionPrompt, STORY_JSON_SYSTEM, STORY_REVISION_SYSTEM } from './story-prompts';

export type StoryProviderResult = {
  provider: LlmProvider | 'fallback';
  story: StoryOutput | null;
};

const LOG_SCOPE = 'story-provider';
const STORY_TEMPERATURE = 0.8;

/**
 * 故事生成的 provider 尝试顺序（结构化与流式共用）：
 * 带照片时优先 OpenAI（只有它接入了视觉）；否则按账号/请求级设置，最后按 STORY_AI_PROVIDER。
 */
export function getStoryProviderOrder(config: SessionStoryConfig): LlmProvider[] {
  if (config.referenceImages?.length) return ['openai', 'anthropic'];
  const configured = (config.aiUpstream?.provider || process.env.STORY_AI_PROVIDER || process.env.AI_STORY_PROVIDER || 'openai').trim().toLowerCase();
  return configured === 'anthropic' || configured === 'claude' || configured === 'auto'
    ? ['anthropic', 'openai']
    : ['openai', 'anthropic'];
}

/** 照片只发给接入了视觉能力的 OpenAI 兼容接口 */
export function providerReceivesImages(provider: LlmProvider, config: SessionStoryConfig) {
  return provider === 'openai' && Boolean(config.referenceImages?.length);
}

function isValidStory(value: unknown): value is StoryOutput {
  const story = value as Partial<StoryOutput> | null;
  return Boolean(story?.title && story.microStory && Array.isArray(story.parentQuestions) && story.universeHints);
}

async function requestStructuredStory(
  provider: LlmProvider,
  config: SessionStoryConfig,
  request: { system: string; prompt: string; withImages: boolean },
): Promise<StoryOutput | null> {
  const upstream = resolveLlmUpstream(provider, config.aiUpstream);
  if (!upstream) {
    logInfo(LOG_SCOPE, 'upstream not configured, skip', { provider });
    return null;
  }

  const text = await completeLlmText(upstream, {
    system: request.system,
    prompt: request.prompt,
    images: request.withImages ? config.referenceImages : undefined,
    temperature: STORY_TEMPERATURE,
    jsonMode: true,
  });
  if (!text) return null;

  try {
    const parsed = JSON.parse(extractJsonObject(text)) as unknown;
    if (!isValidStory(parsed)) {
      logError(LOG_SCOPE, 'invalid structured payload', { provider });
      return null;
    }
    logInfo(LOG_SCOPE, 'structured payload ok', { provider, title: parsed.title });
    return parsed;
  } catch (error) {
    logError(LOG_SCOPE, 'structured payload is not valid JSON', { provider, error });
    return null;
  }
}

async function tryProviders(
  config: SessionStoryConfig,
  run: (provider: LlmProvider) => Promise<StoryOutput | null>,
): Promise<StoryProviderResult> {
  for (const provider of getStoryProviderOrder(config)) {
    const story = await run(provider);
    if (story) return { provider, story };
  }
  return { provider: 'fallback', story: null };
}

export async function generateStoryWithProvider(idea: string, config: SessionStoryConfig = {}): Promise<StoryProviderResult> {
  return tryProviders(config, (provider) => {
    const withImages = providerReceivesImages(provider, config);
    return requestStructuredStory(provider, config, {
      system: STORY_JSON_SYSTEM,
      prompt: buildStoryJsonPrompt(idea, config, { withImages }),
      withImages,
    });
  });
}

/** 改写只基于上一版故事，不附带照片 */
export async function reviseStoryWithProvider(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): Promise<StoryProviderResult> {
  return tryProviders(config, (provider) => requestStructuredStory(provider, config, {
    system: STORY_REVISION_SYSTEM,
    prompt: buildStoryRevisionPrompt(currentStory, instruction, config),
    withImages: false,
  }));
}
