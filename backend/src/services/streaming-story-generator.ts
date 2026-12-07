import { logError, logInfo } from '../lib/logger';
import { resolveLlmUpstream, streamLlmText, type LlmProvider, type LlmUpstream } from './llm-client';
import type { SessionStoryConfig } from './session-config';
import type { StoryOutput } from './story-generator';
import { buildStoryStreamPrompt, STORY_STREAM_SYSTEM } from './story-prompts';
import { getStoryProviderOrder, providerReceivesImages } from './story-provider';

export type StoryStreamEvent =
  | { type: 'title'; text: string }
  | { type: 'summary'; text: string }
  | { type: 'sentence'; text: string }
  | { type: 'question'; text: string }
  | { type: 'done' }
  /** 本次尝试已推送的内容作废：客户端应清空流式卡片和逐句音频，等待重新输出 */
  | { type: 'reset' };

const LOG_SCOPE = 'streaming-story-generator';

function parseStreamLine(line: string): StoryStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<StoryStreamEvent>;
    if (!parsed || typeof parsed.type !== 'string') return null;
    if (parsed.type === 'done') return { type: 'done' };
    if (
      (parsed.type === 'title' || parsed.type === 'summary' || parsed.type === 'sentence' || parsed.type === 'question') &&
      typeof parsed.text === 'string' &&
      parsed.text.trim()
    ) {
      return { type: parsed.type, text: parsed.text.trim() };
    }
  } catch {
    return null;
  }
  return null;
}

export function buildStoryFromStreamEvents(events: StoryStreamEvent[]): StoryOutput {
  const title = events.find((event): event is Extract<StoryStreamEvent, { type: 'title' }> => event.type === 'title')?.text || '新的故事';
  const summary = events.find((event): event is Extract<StoryStreamEvent, { type: 'summary' }> => event.type === 'summary')?.text || '';
  const sentences = events.filter((event): event is Extract<StoryStreamEvent, { type: 'sentence' }> => event.type === 'sentence').map((event) => event.text);
  const questions = events.filter((event): event is Extract<StoryStreamEvent, { type: 'question' }> => event.type === 'question').map((event) => event.text).slice(0, 3);

  return {
    title,
    sparkSummary: summary || sentences.slice(0, 2).join(''),
    seedCard: {
      genre: 'streaming',
      protagonist: '孩子刚刚想到的主角',
      conflict: summary || '一个正在长出来的小冒险',
      nextStep: questions[0] || '继续问一句，让故事往前走。',
    },
    microStory: sentences.join(''),
    parentQuestions: questions.length > 0 ? questions : ['这个故事里你最想继续问哪一句？', '下一步谁会出现？', '这个地方还藏着什么？'],
    universeHints: {
      likelyAssetType: 'story',
      possibleTags: ['流式生成', '语音播放', '亲子共创'],
    },
  };
}

/** 用单个上游流式生成：把模型文本增量切成 NDJSON 行，逐行解析为事件并回调 */
async function streamStoryFromUpstream(
  upstream: LlmUpstream,
  idea: string,
  config: SessionStoryConfig,
  onEvent: (event: StoryStreamEvent) => void,
  clientSignal?: AbortSignal,
): Promise<StoryOutput | null> {
  const withImages = providerReceivesImages(upstream.provider, config);
  const events: StoryStreamEvent[] = [];
  let lineBuffer = '';
  const emitLine = (line: string) => {
    const event = parseStreamLine(line);
    if (!event) return;
    events.push(event);
    onEvent(event);
  };

  const completed = await streamLlmText(upstream, {
    system: STORY_STREAM_SYSTEM,
    prompt: buildStoryStreamPrompt(idea, config, { withImages }),
    images: withImages ? config.referenceImages : undefined,
    temperature: 0.8,
    signal: clientSignal,
  }, (delta) => {
    lineBuffer += delta;
    const lines = lineBuffer.split('\n');
    lineBuffer = lines.pop() || '';
    lines.forEach(emitLine);
  });
  if (!completed) return null;
  emitLine(lineBuffer);

  const story = buildStoryFromStreamEvents(events);
  if (!story.microStory) {
    logError(LOG_SCOPE, 'stream produced incomplete story', { provider: upstream.provider });
    return null;
  }
  logInfo(LOG_SCOPE, 'stream story ok', {
    provider: upstream.provider,
    title: story.title,
    sentenceCount: events.filter((event) => event.type === 'sentence').length,
  });
  return story;
}

/**
 * 按 provider 顺序流式生成故事；全部失败返回 null，由调用方决定是否走非流式兜底。
 * clientSignal 触发后立即取消当前上游，且不再尝试后续 provider。
 *
 * 某个 provider 输出到一半失败时，会先推送 reset 事件让客户端丢弃半截内容，
 * 再尝试下一个 provider。因此返回 null 时客户端视图已是干净的，兜底可直接补推。
 */
export async function streamStoryFromIdeaWithProvider(
  idea: string,
  config: SessionStoryConfig,
  onEvent: (event: StoryStreamEvent) => void,
  clientSignal?: AbortSignal,
): Promise<{ provider: LlmProvider; story: StoryOutput } | null> {
  for (const provider of getStoryProviderOrder(config)) {
    if (clientSignal?.aborted) return null;
    const upstream = resolveLlmUpstream(provider, config.aiUpstream);
    if (!upstream) continue;

    let emittedCount = 0;
    const story = await streamStoryFromUpstream(upstream, idea, config, (event) => {
      emittedCount += 1;
      onEvent(event);
    }, clientSignal);
    if (story) return { provider, story };

    // 客户端已断开时无需撤回；否则撤回本次尝试的半截输出，避免与后续输出拼接重复
    if (emittedCount > 0 && !clientSignal?.aborted) {
      logInfo(LOG_SCOPE, 'stream attempt failed after partial output, reset sent', { provider, emittedCount });
      onEvent({ type: 'reset' });
    }
  }
  return null;
}
