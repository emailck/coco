import { prisma } from '../lib/db';
import type { SessionStoryContextTurn, StoryReferenceImage } from './session-config';
import { buildSessionContextTurns, SESSION_CONTEXT_MAX_TURNS } from './session-context';

export type SessionGenerationHistory = {
  contextTurns: SessionStoryContextTurn[];
  referenceImages: StoryReferenceImage[];
};

/**
 * 为一次续写加载生成所需的历史，只查询真正会用到的数据：
 * - 最近 N 条消息和最近 N 条生成结果（依赖 contextId+createdAt 索引），不再全量读取整条创作线；
 * - 参考照片按 id 单独查询，保证照片早于历史窗口时仍能被带入生成。
 *
 * 调用方需自行确认 contextId 属于当前用户；本函数只按 contextId 过滤。
 */
export async function loadSessionGenerationHistory(
  contextId: string,
  photoMessageIds: string[],
): Promise<SessionGenerationHistory> {
  const [recentMessages, recentItems, photoMessages] = await Promise.all([
    prisma.message.findMany({
      where: { contextId },
      orderBy: { createdAt: 'desc' },
      take: SESSION_CONTEXT_MAX_TURNS,
      select: { role: true, type: true, rawText: true, transcript: true, mediaUrl: true, createdAt: true },
    }),
    prisma.generatedItem.findMany({
      where: { contextId },
      orderBy: { createdAt: 'desc' },
      take: SESSION_CONTEXT_MAX_TURNS,
      select: { title: true, sparkSummary: true, microStory: true, createdAt: true },
    }),
    photoMessageIds.length
      ? prisma.message.findMany({
          where: { id: { in: photoMessageIds }, contextId, type: 'image', mediaUrl: { not: null } },
          orderBy: { createdAt: 'asc' },
          select: { mediaUrl: true, rawText: true },
        })
      : Promise.resolve([]),
  ]);

  return {
    // buildSessionContextTurns 内部会按时间合并排序，这里无需再反转
    contextTurns: buildSessionContextTurns(recentMessages, recentItems),
    referenceImages: photoMessages.map((item) => ({ path: item.mediaUrl as string, mimeType: item.rawText || undefined })),
  };
}
