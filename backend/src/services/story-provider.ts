import type { StoryOutput } from './story-generator';
import type { SessionStoryConfig } from './session-config';
import { generateStoryFromIdeaWithOpenAI, reviseStoryWithOpenAI } from './openai-story-generator';

export type StoryProviderResult = {
  provider: 'openai' | 'fallback';
  story: StoryOutput | null;
};

export async function generateStoryWithProvider(idea: string, config: SessionStoryConfig = {}): Promise<StoryProviderResult> {
  const openai = await generateStoryFromIdeaWithOpenAI(idea, config);
  if (openai) {
    return {
      provider: 'openai',
      story: openai,
    };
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
  const openai = await reviseStoryWithOpenAI(currentStory, instruction, config);
  if (openai) {
    return {
      provider: 'openai',
      story: openai,
    };
  }

  return {
    provider: 'fallback',
    story: null,
  };
}
