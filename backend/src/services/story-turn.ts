import { prisma } from '../lib/db';
import type { NdjsonStream } from '../lib/ndjson-stream';
import { toRuntimeAiUpstream } from './ai-upstream-settings';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig, withRuntimeAiUpstream, type SessionStoryConfig } from './session-config';
import { loadSessionGenerationHistory } from './session-history';
import { generateStoryFromIdeaDetailed, type StoryGenerationResult, type StoryOutput } from './story-generator';
import { streamStoryFromIdeaWithProvider } from './streaming-story-generator';

/**
 * 一轮故事生成（续写 / 改写）的公共流程：
 *
 *   prepareStoryTurn ─→ buildContinuationConfig ─→ 写入本轮消息 ─→ 生成 ─→ saveStoryTurnResult
 *   （合并风格+上游）     （限量历史，须先于写消息）                 （流式见 streamStoryTurn）
 */

export type AiUpstreamApplier = (config: SessionStoryConfig) => SessionStoryConfig;

export type StoryTurn = {
  contextId: string;
  /** 本轮生效、最终会持久化到会话上的配置（不含历史与 AI 上游等运行时字段） */
  effectiveConfig: SessionStoryConfig;
  /** 叠加 AI 上游设置；必须在 mergeSessionStoryConfig 之后调用，因为 merge 会规范化掉 aiUpstream */
  withAiUpstream: AiUpstreamApplier;
};

/**
 * 存储配置 + 本次请求风格 → 生效配置。
 * incomingStyle 三态见 pickStyle：undefined 沿用、null 恢复自动、字符串覆盖。
 * 注意不能直接 merge { style: undefined }：merge 按"字段存在"判断，会把已保存的风格清掉。
 */
export function resolveStoryConfig(storedConfig: unknown, incomingStyle?: string | null) {
  const currentConfig = normalizeSessionStoryConfig(storedConfig);
  const effectiveConfig = incomingStyle === undefined
    ? currentConfig
    : mergeSessionStoryConfig(currentConfig, { style: incomingStyle ?? undefined });
  return { currentConfig, effectiveConfig, styleChanged: effectiveConfig.style !== currentConfig.style };
}

/** 组合账号级与请求级 AI 上游设置，请求级优先 */
export function createAiUpstreamApplier(userAiUpstreamJson: unknown, requestAiUpstream: unknown): AiUpstreamApplier {
  const userAiUpstream = userAiUpstreamJson ? toRuntimeAiUpstream(userAiUpstreamJson) : undefined;
  return (config) => withRuntimeAiUpstream(userAiUpstream ? { ...config, aiUpstream: userAiUpstream } : config, requestAiUpstream);
}

/**
 * 准备一轮生成：合并本次风格（有变化立即落库，即便后续生成失败也保留用户的选择），
 * 并读取账号级 AI 上游设置。调用方需已确认 contextId 属于 userId。
 */
export async function prepareStoryTurn(params: {
  userId: string;
  contextId: string;
  storedConfig: unknown;
  incomingStyle?: string | null;
  requestAiUpstream?: unknown;
}): Promise<StoryTurn> {
  const { effectiveConfig, styleChanged } = resolveStoryConfig(params.storedConfig, params.incomingStyle);

  const [userSettings] = await Promise.all([
    prisma.user.findUnique({ where: { id: params.userId }, select: { aiUpstreamJson: true } }),
    styleChanged
      ? prisma.creativeSession.update({ where: { id: params.contextId }, data: { configJson: effectiveConfig } })
      : Promise.resolve(null),
  ]);

  return {
    contextId: params.contextId,
    effectiveConfig,
    withAiUpstream: createAiUpstreamApplier(userSettings?.aiUpstreamJson, params.requestAiUpstream),
  };
}

/** 续写所需的完整生成配置。必须在写入本轮消息之前调用，避免本次输入重复出现在历史里 */
export async function buildContinuationConfig(turn: StoryTurn, photoMessageIds: string[]): Promise<SessionStoryConfig> {
  const history = await loadSessionGenerationHistory(turn.contextId, photoMessageIds);
  return turn.withAiUpstream(mergeSessionStoryConfig(turn.effectiveConfig, history));
}

/** 把完整故事拆成与上游流式一致的事件，用于非流式兜底时补推给客户端 */
function writeStoryAsEvents(story: StoryOutput, stream: NdjsonStream) {
  stream.write({ event: 'story', data: { type: 'title', text: story.title } });
  stream.write({ event: 'story', data: { type: 'summary', text: story.sparkSummary } });
  for (const sentence of story.microStory.split(/(?<=[。！？!?])/).map((part) => part.trim()).filter(Boolean)) {
    stream.write({ event: 'story', data: { type: 'sentence', text: sentence } });
  }
  for (const question of story.parentQuestions) {
    stream.write({ event: 'story', data: { type: 'question', text: question } });
  }
}

/**
 * 流式生成一轮故事：边生成边推送 story 事件；上游流式失败时回退非流式生成并拆句补推。
 * 流式失败前已推送的半截内容由生成器用 reset 事件撤回，这里补推前无需再处理。
 * 客户端已断开时返回 null —— 调用方此时不应落库结果。
 */
export async function streamStoryTurn(
  idea: string,
  generationConfig: SessionStoryConfig,
  stream: NdjsonStream,
): Promise<StoryGenerationResult | null> {
  const streamed = await streamStoryFromIdeaWithProvider(
    idea,
    generationConfig,
    (event) => stream.write({ event: 'story', data: event }),
    stream.signal,
  );
  if (stream.signal.aborted) return null;
  if (streamed) return streamed;

  const generation = await generateStoryFromIdeaDetailed(idea, generationConfig);
  writeStoryAsEvents(generation.story, stream);
  return generation;
}

/** 保存生成结果，并把会话标题、摘要、配置更新为最新一版 */
export async function saveStoryTurnResult(turn: StoryTurn, sourceMessageId: string, story: StoryOutput) {
  const generated = await prisma.generatedItem.create({
    data: {
      contextId: turn.contextId,
      sourceMessageId,
      title: story.title,
      sparkSummary: story.sparkSummary,
      seedCardJson: story.seedCard,
      microStory: story.microStory,
      parentQuestionsJson: story.parentQuestions,
      universeHintsJson: story.universeHints,
    },
  });

  await prisma.creativeSession.update({
    where: { id: turn.contextId },
    data: {
      title: story.title,
      summary: story.sparkSummary,
      configJson: turn.effectiveConfig,
    },
  });

  return generated;
}
