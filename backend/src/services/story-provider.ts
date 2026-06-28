import type { StoryOutput } from './story-generator';
import type { SessionStoryConfig } from './session-config';
import { generateStoryFromIdeaWithAnthropic, reviseStoryWithAnthropic } from './anthropic-story-generator';
import { generateStoryFromIdeaWithOpenAI, reviseStoryWithOpenAI } from './openai-story-generator';

export type StoryProviderResult = {
  provider: 'openai' | 'anthropic' | 'fallback';
  story: StoryOutput | null;
};

function getStoryProviderOrder(): Array<'anthropic' | 'openai'> {
  const configured = (process.env.STORY_AI_PROVIDER || process.env.AI_STORY_PROVIDER || 'openai').trim().toLowerCase();
  if (configured === 'anthropic' || configured === 'claude') return ['anthropic', 'openai'];
  if (configured === 'auto') return ['anthropic', 'openai'];
  return ['openai', 'anthropic'];
}

function getStoryProviderOrderForConfig(config: SessionStoryConfig): Array<'anthropic' | 'openai'> {
  if (config.referenceImages?.length) return ['openai', 'anthropic'];
  if (config.aiUpstream?.provider === 'anthropic') return ['anthropic', 'openai'];
  if (config.aiUpstream?.provider === 'openai') return ['openai', 'anthropic'];
  return getStoryProviderOrder();
}

export async function generateStoryWithProvider(idea: string, config: SessionStoryConfig = {}): Promise<StoryProviderResult> {
  for (const provider of getStoryProviderOrderForConfig(config)) {
    const story = provider === 'anthropic'
      ? await generateStoryFromIdeaWithAnthropic(idea, config)
      : await generateStoryFromIdeaWithOpenAI(idea, config);
    if (story) {
      return { provider, story };
    }
  }

  return {
    provider: 'fallback',
    story: null,
  };
}

export async function reviseStoryWithProvider(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): Promise<StoryProviderResult> {
  for (const provider of getStoryProviderOrderForConfig(config)) {
    const story = provider === 'anthropic'
      ? await reviseStoryWithAnthropic(currentStory, instruction, config)
      : await reviseStoryWithOpenAI(currentStory, instruction, config);
    if (story) {
      return { provider, story };
    }
  }

  return {
    provider: 'fallback',
    story: null,
  };
}
