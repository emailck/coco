import type { Prisma } from '@prisma/client';
import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { logError, logInfo } from '../../lib/logger';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';
import { completeLlmText, extractJsonObject, resolveLlmUpstream, type LlmProvider } from '../../services/llm-client';
import type { StoryAiUpstreamConfig } from '../../services/session-config';

/**
 * 产品边界：家长端是"理解孩子"的窗口，不是心理分析或监控工具。
 * 怪物、害怕、打斗、死亡/消失等是儿童创作和好奇心的正常内容，不作为问题信号；
 * 只有自伤/自杀类高危表达才提醒家长（attention）。
 */
type ConcernLevel = 'none' | 'attention';

type ParentInsight = {
  interests: string[];
  strengths: string[];
  questions: string[];
  /** 仅在 concernLevel 为 attention 时非空 */
  attentionSignals: string[];
  concernLevel: ConcernLevel;
  conversationStarters: string[];
  summary: string;
};

type ParentInsightProvider = 'openai' | 'anthropic' | 'heuristic';

type ParentInsightAnalysis = {
  provider: ParentInsightProvider;
  insight: ParentInsight;
  createdAt?: Date;
};

type InsightCandidateText = {
  childInputs: string[];
  creations: string[];
  parentQuestions: string[];
  tags: string[];
};

const INSIGHT_SYSTEM_INSTRUCTION = 'You help parents understand and connect with their child through the child\'s creative records. Write Simplified Chinese. Be warm, non-diagnostic and practical; never label the child or treat imaginative themes (monsters, fear, fights, death) as problems. Only flag explicit self-harm or suicide-related expressions. Return valid JSON only.';

const MAX_SESSIONS = 30;
const MAX_RECENT_SESSIONS = 8;
const MAX_RECENT_MESSAGES = 24;

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim()) : [];
}

function normalizeTag(value: string) {
  return value.trim().replace(/^#/, '').slice(0, 18);
}

function unique(values: string[], limit: number) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= limit) break;
  }
  return result;
}

function pickTopWords(texts: string[], limit: number) {
  const stopWords = new Set(['一个', '这个', '那个', '然后', '因为', '所以', '如果', '可以', '就是', '什么', '怎么', '为什么', '孩子', '故事', '一下', '还有', '他们', '我们', '自己', '时候', '没有']);
  const counts = new Map<string, number>();
  const joined = texts.join(' ');
  const matches = joined.match(/[\p{Script=Han}A-Za-z0-9]{2,12}/gu) || [];
  for (const raw of matches) {
    const word = raw.trim();
    if (stopWords.has(word) || /^\d+$/.test(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

function inferInterests(text: InsightCandidateText) {
  const fromTags = unique(text.tags.map(normalizeTag), 8);
  const fromWords = pickTopWords([...text.childInputs, ...text.creations], 8);
  return unique([...fromTags, ...fromWords], 8);
}

const SELF_HARM_PATTERN = /不想活|自杀|伤害自己|杀了自己|死了算了|想死/;
const SELF_HARM_SIGNAL = '出现过自我伤害或不想继续生活相关表达，需要家长重点关注，并结合现实状态及时陪伴和求助。';

/** 只识别自伤/自杀类高危表达；其余创作内容一律不视为信号 */
function inferAttentionSignals(childInputs: string[]): { concernLevel: ConcernLevel; attentionSignals: string[] } {
  return SELF_HARM_PATTERN.test(childInputs.join('。'))
    ? { concernLevel: 'attention', attentionSignals: [SELF_HARM_SIGNAL] }
    : { concernLevel: 'none', attentionSignals: [] };
}

function normalizeProvider(value: string): ParentInsightProvider {
  return value === 'openai' || value === 'anthropic' || value === 'heuristic' ? value : 'heuristic';
}

function buildHeuristicInsight(text: InsightCandidateText, childName: string, sessionCount: number): ParentInsight {
  const interests = inferInterests(text);
  const recentQuestions = unique(text.childInputs.filter((item) => /[？?吗呢]|为什么|怎么|会不会|能不能/.test(item)).slice(-8).reverse(), 5);
  const starters = unique([
    ...text.parentQuestions,
    ...interests.map((item) => `你最喜欢「${item}」里的哪一部分？如果继续长大，它会变成什么？`),
    `今天哪一个想法最像 ${childName} 自己发明的？`,
  ], 5);
  const attention = inferAttentionSignals(text.childInputs);

  return {
    interests: interests.length ? interests : ['还需要更多创作记录来判断兴趣线索'],
    strengths: unique([
      sessionCount >= 3 ? '愿意持续把想法接进同一个私人宇宙' : '已经开始把零散灵感表达出来',
      text.childInputs.some((item) => /为什么|怎么|会不会|能不能/.test(item)) ? '会主动提出因果、规则或可能性问题' : '愿意通过角色和情节表达想象',
      text.creations.length ? '能够把一句灵感延展成角色、场景或故事结果' : '正在积累第一批创作素材',
    ], 4),
    questions: recentQuestions.length ? recentQuestions : ['最近记录里暂时没有明显疑问句，可以继续留意孩子主动问的问题。'],
    attentionSignals: attention.attentionSignals,
    concernLevel: attention.concernLevel,
    conversationStarters: starters,
    summary: `${childName} 最近共有 ${sessionCount} 条创作线。当前更适合把家长端当作“理解孩子”的窗口：看见孩子问什么、反复创造什么，再用轻柔问题接住，而不是下结论。`,
  };
}

function sanitizeInsight(value: unknown, fallback: ParentInsight): ParentInsight {
  const input = typeof value === 'object' && value ? value as Record<string, unknown> : {};
  const interests = unique(asStringArray(input.interests), 8);
  const strengths = unique(asStringArray(input.strengths), 6);
  const questions = unique(asStringArray(input.questions), 6);
  const conversationStarters = unique(asStringArray(input.conversationStarters), 6);

  // 关键词规则命中自伤表达时强制 attention，模型输出无法将其降级；
  // 旧报告里的 watch 等级及其信号一律视为 none 丢弃。
  const concernLevel: ConcernLevel = fallback.concernLevel === 'attention' || input.concernLevel === 'attention' ? 'attention' : 'none';
  const attentionSignals = concernLevel === 'attention'
    ? unique([...fallback.attentionSignals, ...asStringArray(input.attentionSignals)], 5)
    : [];

  return {
    interests: interests.length ? interests : fallback.interests,
    strengths: strengths.length ? strengths : fallback.strengths,
    questions: questions.length ? questions : fallback.questions,
    attentionSignals,
    concernLevel,
    conversationStarters: conversationStarters.length ? conversationStarters : fallback.conversationStarters,
    summary: typeof input.summary === 'string' && input.summary.trim() ? input.summary.trim() : fallback.summary,
  };
}

/** 请求一次模型洞察；上游未配置、调用失败或输出不是合法 JSON 时返回 null */
async function requestModelInsight(provider: LlmProvider, prompt: string, aiUpstream: StoryAiUpstreamConfig | undefined) {
  const upstream = resolveLlmUpstream(provider, aiUpstream);
  if (!upstream) return null;

  const text = await completeLlmText(upstream, {
    system: INSIGHT_SYSTEM_INSTRUCTION,
    prompt,
    temperature: 0.4,
    maxTokens: 1600,
    jsonMode: true,
  });
  if (!text) return null;

  try {
    return JSON.parse(extractJsonObject(text)) as unknown;
  } catch (error) {
    logError('parent-insights', 'insight payload is not valid JSON', { provider, error });
    return null;
  }
}

function buildInsightPrompt(childName: string, text: InsightCandidateText, stats: Record<string, unknown>) {
  return `请根据下面的孩子创作记录，帮助家长理解孩子最近在关注什么、喜欢创造什么，以及可以怎样自然地接话。不要做医学、心理诊断，不要给孩子贴标签，不要把记录写成问题清单。
怪物、鬼、害怕、黑暗、噩梦、打斗、坏蛋、爆炸、死亡、消失、孤单等都是儿童创作和好奇心的正常内容，不要当作问题或信号。
唯一例外：只有孩子原话中明确出现自我伤害、自杀、不想活等高危表达时，才把 concernLevel 设为 attention，并在 attentionSignals 中简要说明；其他情况一律返回 none 和空数组。

请严格返回 JSON：
{
  "interests": ["兴趣主题"],
  "strengths": ["表达或创作优势"],
  "questions": ["孩子问过或反复靠近的问题"],
  "attentionSignals": ["仅限自伤/自杀类高危表达；没有则返回空数组"],
  "concernLevel": "none | attention",
  "conversationStarters": ["家长可以怎么问"],
  "summary": "一段给家长的总览"
}

孩子：${childName}
统计：${JSON.stringify(stats)}
孩子原话/转写：${JSON.stringify(text.childInputs.slice(-24))}
作品摘要：${JSON.stringify(text.creations.slice(-16))}
系统给家长的问题：${JSON.stringify(text.parentQuestions.slice(-16))}
标签：${JSON.stringify(text.tags.slice(-20))}`;
}

async function generateParentInsight(childName: string, text: InsightCandidateText, stats: Record<string, unknown>, aiUpstreamJson: unknown): Promise<ParentInsightAnalysis> {
  const fallback = buildHeuristicInsight(text, childName, Number(stats.sessionCount || 0));
  const prompt = buildInsightPrompt(childName, text, stats);
  const aiUpstream = aiUpstreamJson ? toRuntimeAiUpstream(aiUpstreamJson) : undefined;
  const order: LlmProvider[] = aiUpstream?.provider === 'anthropic' ? ['anthropic', 'openai'] : ['openai', 'anthropic'];

  for (const provider of order) {
    const raw = await requestModelInsight(provider, prompt, aiUpstream);
    if (raw) {
      logInfo('parent-insights', `using ${provider} insight provider`);
      return { provider, insight: sanitizeInsight(raw, fallback) };
    }
  }

  return { provider: 'heuristic', insight: fallback };
}

const parentInsightsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/parent/insights', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) return reply.status(401).send({ error: 'unauthorized' });

      const query = request.query as { analyze?: string; ai?: string };
      const shouldAnalyze = query.analyze === '1' || query.ai === '1';
      const user = shouldAnalyze ? await prisma.user.findUnique({ where: { id: userId }, select: { aiUpstreamJson: true } }) : null;
      const sessions = await prisma.creativeSession.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: MAX_SESSIONS,
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
          generatedItems: { orderBy: { createdAt: 'asc' } },
        },
      });
      const assets = await prisma.universeAsset.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 80,
      });

      const childCounts = new Map<string, number>();
      for (const session of sessions) childCounts.set(session.childId, (childCounts.get(session.childId) || 0) + 1);
      const primaryChildName = [...childCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '孩子';
      const childInputs = sessions.flatMap((session) => session.messages)
        .filter((message) => message.role === 'child')
        .map((message) => message.transcript || message.rawText || '')
        .filter(Boolean);
      const creations = sessions.flatMap((session) => session.generatedItems)
        .map((item) => item.sparkSummary || item.microStory || item.title || '')
        .filter(Boolean);
      const parentQuestions = sessions.flatMap((session) => session.generatedItems.flatMap((item) => asStringArray(item.parentQuestionsJson)));
      const generatedTags = sessions.flatMap((session) => session.generatedItems.flatMap((item) => {
        const hints = item.universeHintsJson as { possibleTags?: unknown } | null;
        return asStringArray(hints?.possibleTags);
      }));
      const assetTags = assets.flatMap((asset) => {
        const metadata = asset.metadataJson as { possibleTags?: unknown; tags?: unknown } | null;
        return [...asStringArray(metadata?.possibleTags), ...asStringArray(metadata?.tags), asset.type, asset.title];
      });
      const text: InsightCandidateText = { childInputs, creations, parentQuestions, tags: [...generatedTags, ...assetTags] };

      const totalMessages = sessions.reduce((sum, session) => sum + session.messages.length, 0);
      const totalGeneratedItems = sessions.reduce((sum, session) => sum + session.generatedItems.length, 0);
      const questionCount = childInputs.filter((item) => /[？?吗呢]|为什么|怎么|会不会|能不能/.test(item)).length;
      const activeDays = new Set(sessions.map((session) => session.updatedAt.toISOString().slice(0, 10))).size;
      const topInterests = inferInterests(text);
      const stats = {
        sessionCount: sessions.length,
        messageCount: totalMessages,
        childMessageCount: childInputs.length,
        creationCount: totalGeneratedItems,
        questionCount,
        activeDays,
        assetCount: assets.length,
        childCount: childCounts.size,
        topInterests,
      };
      const fallbackInsight = buildHeuristicInsight(text, primaryChildName, sessions.length);
      let analysis: ParentInsightAnalysis | null = null;

      if (shouldAnalyze) {
        const generated = await generateParentInsight(primaryChildName, text, stats, user?.aiUpstreamJson);
        const report = await prisma.parentInsightReport.create({
          data: {
            userId,
            childId: primaryChildName,
            provider: generated.provider,
            insightJson: generated.insight as unknown as Prisma.InputJsonValue,
            statsJson: stats as unknown as Prisma.InputJsonValue,
            sourceRangeJson: {
              maxSessions: MAX_SESSIONS,
              latestSessionUpdatedAt: sessions[0]?.updatedAt.toISOString() || null,
              sessionIds: sessions.map((session) => session.id),
            } as Prisma.InputJsonValue,
          },
        });
        analysis = { ...generated, createdAt: report.createdAt };
      } else {
        const latestReport = await prisma.parentInsightReport.findFirst({
          where: { userId, childId: primaryChildName },
          orderBy: { createdAt: 'desc' },
        });
        analysis = latestReport ? {
          provider: normalizeProvider(latestReport.provider),
          insight: sanitizeInsight(latestReport.insightJson, fallbackInsight),
          createdAt: latestReport.createdAt,
        } : null;
      }

      return {
        child: { name: primaryChildName, childCount: childCounts.size },
        stats,
        analysis,
        recentSessions: sessions.slice(0, MAX_RECENT_SESSIONS).map((session) => ({
          id: session.id,
          childId: session.childId,
          title: session.title,
          summary: session.summary,
          updatedAt: session.updatedAt,
          messageCount: session.messages.length,
          creationCount: session.generatedItems.length,
          latestCreationTitle: session.generatedItems[session.generatedItems.length - 1]?.title || null,
        })),
        recentMessages: sessions.flatMap((session) => session.messages.map((message) => ({
          id: message.id,
          contextId: session.id,
          contextTitle: session.title,
          childId: session.childId,
          role: message.role,
          type: message.type,
          text: message.transcript || message.rawText || (message.type === 'image' ? '照片' : ''),
          createdAt: message.createdAt,
        }))).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, MAX_RECENT_MESSAGES),
        recentCreations: sessions.flatMap((session) => session.generatedItems.map((item) => ({
          id: item.id,
          contextId: session.id,
          childId: session.childId,
          title: item.title,
          summary: item.sparkSummary,
          microStory: item.microStory,
          parentQuestions: asStringArray(item.parentQuestionsJson),
          createdAt: item.createdAt,
        }))).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 12),
      };
    } catch (error) {
      fastify.log.error(error, 'GET /parent/insights failed');
      return reply.status(500).send({ error: 'parent_insights_failed' });
    }
  });
};

export default parentInsightsRoute;
