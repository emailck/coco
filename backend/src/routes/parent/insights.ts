import type { Prisma } from '@prisma/client';
import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { logError, logInfo } from '../../lib/logger';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';

type ConcernLevel = 'none' | 'watch' | 'attention';

type ParentInsight = {
  interests: string[];
  strengths: string[];
  questions: string[];
  attentionSignals: string[];
  concernLevel: ConcernLevel;
  possibleConcerns: string[];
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

function inferPossibleConcerns(childInputs: string[]) {
  const joined = childInputs.join('。');
  const concerns: string[] = [];
  if (/害怕|恐怖|噩梦|怪物|鬼|吓/.test(joined)) concerns.push('出现过害怕、怪物或噩梦相关表达，可用温和追问确认是在创作设定还是现实担心。');
  if (/死|死亡|消失|永远|不见/.test(joined)) concerns.push('出现过关于消失、死亡或永远分离的问题，适合用稳定、诚实且不吓人的方式陪孩子聊。');
  if (/没人|孤单|孤独|不要我|不喜欢我/.test(joined)) concerns.push('出现过孤单或被拒绝的词，建议多观察是否只是故事冲突，或在生活中也反复出现。');
  if (/打|杀|坏蛋|爆炸|流血/.test(joined)) concerns.push('有较强冲突或战斗想象，先理解其冒险表达，再引导角色如何保护自己和别人。');
  return concerns.length ? concerns : ['暂未看到需要立即担心的明显信号；更适合把这些记录当作理解兴趣和表达方式的窗口。'];
}

function inferAttentionSignals(childInputs: string[]) {
  const joined = childInputs.join('。');
  const signals: string[] = [];
  let concernLevel: ConcernLevel = 'none';

  if (/不想活|自杀|伤害自己|杀了自己|死了算了|想死/.test(joined)) {
    signals.push('出现过自我伤害或不想继续生活相关表达，需要家长重点关注，并结合现实状态及时陪伴和求助。');
    concernLevel = 'attention';
  }
  if (/没人喜欢我|没有人喜欢我|不要我|讨厌我|孤单|孤独|没人陪/.test(joined)) {
    signals.push('出现过孤单、被拒绝或“没人喜欢我”一类表达，建议观察是否在日常生活中反复出现。');
    if (concernLevel !== 'attention') concernLevel = 'watch';
  }
  if (/害怕|恐怖|噩梦|睡不着|怪物|鬼|吓/.test(joined)) {
    signals.push('出现过害怕、噩梦或睡不着相关表达，适合确认这是故事设定还是现实里的持续担心。');
    if (concernLevel !== 'attention') concernLevel = 'watch';
  }
  if (/流血|杀|打死|爆炸|伤口|受伤/.test(joined)) {
    signals.push('出现过较强冲突、伤害或战斗画面，可以温和引导孩子讨论安全边界和保护方式。');
    if (concernLevel !== 'attention') concernLevel = 'watch';
  }

  return { concernLevel, attentionSignals: unique(signals, 5) };
}

function normalizeConcernLevel(value: unknown, fallback: ConcernLevel): ConcernLevel {
  return value === 'none' || value === 'watch' || value === 'attention' ? value : fallback;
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
    possibleConcerns: inferPossibleConcerns(text.childInputs),
    conversationStarters: starters,
    summary: `${childName} 最近共有 ${sessionCount} 条创作线。当前更适合把家长端当作“理解孩子”的窗口：看见孩子问什么、反复创造什么，再用轻柔问题接住，而不是下结论。`,
  };
}

function extractJsonObject(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1]?.trim();
  const candidate = fenced || trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  return start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
}

function sanitizeInsight(value: unknown, fallback: ParentInsight): ParentInsight {
  const input = typeof value === 'object' && value ? value as Record<string, unknown> : {};
  const interests = unique(asStringArray(input.interests), 8);
  const strengths = unique(asStringArray(input.strengths), 6);
  const questions = unique(asStringArray(input.questions), 6);
  const attentionSignals = unique(asStringArray(input.attentionSignals), 5);
  const possibleConcerns = unique(asStringArray(input.possibleConcerns), 5);
  const conversationStarters = unique(asStringArray(input.conversationStarters), 6);
  return {
    interests: interests.length ? interests : fallback.interests,
    strengths: strengths.length ? strengths : fallback.strengths,
    questions: questions.length ? questions : fallback.questions,
    attentionSignals: attentionSignals.length ? attentionSignals : fallback.attentionSignals,
    concernLevel: normalizeConcernLevel(input.concernLevel, fallback.concernLevel),
    possibleConcerns: possibleConcerns.length ? possibleConcerns : fallback.possibleConcerns,
    conversationStarters: conversationStarters.length ? conversationStarters : fallback.conversationStarters,
    summary: typeof input.summary === 'string' && input.summary.trim() ? input.summary.trim() : fallback.summary,
  };
}

async function callOpenAIInsight(prompt: string, aiUpstreamJson: unknown) {
  const runtime = aiUpstreamJson ? toRuntimeAiUpstream(aiUpstreamJson) : undefined;
  const upstream = runtime?.provider === 'openai' ? runtime : undefined;
  const baseUrl = upstream?.baseUrl || process.env.OPENAI_BASE_URL;
  const apiKey = upstream?.apiKey || process.env.OPENAI_API_KEY;
  const model = upstream?.model || process.env.OPENAI_MODEL || 'gpt-5.4';
  if (!baseUrl || !apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TIMEOUT_MS || 60000));
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You analyze child creativity records for parents. Write Simplified Chinese. Be warm, non-diagnostic, practical, and alert to unusual concern signals without labeling the child. Return JSON only.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    return content ? JSON.parse(extractJsonObject(content)) : null;
  } catch (error) {
    logError('parent-insights', 'openai insight failed', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callAnthropicInsight(prompt: string, aiUpstreamJson: unknown) {
  const runtime = aiUpstreamJson ? toRuntimeAiUpstream(aiUpstreamJson) : undefined;
  const upstream = runtime?.provider === 'anthropic' ? runtime : undefined;
  const apiKey = upstream?.apiKey || process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  const baseUrl = (upstream?.baseUrl || process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const model = upstream?.model || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.ANTHROPIC_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 60000));
  try {
    const url = baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01' },
      body: JSON.stringify({
        model,
        max_tokens: 1600,
        temperature: 0.4,
        system: 'You analyze child creativity records for parents. Write Simplified Chinese. Be warm, non-diagnostic, practical, and alert to unusual concern signals without labeling the child. Return valid JSON only.',
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json() as { content?: Array<{ type?: string; text?: string }> };
    const content = data.content?.map((part) => part.type === 'text' ? part.text || '' : '').join('').trim();
    return content ? JSON.parse(extractJsonObject(content)) : null;
  } catch (error) {
    logError('parent-insights', 'anthropic insight failed', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildInsightPrompt(childName: string, text: InsightCandidateText, stats: Record<string, unknown>) {
  return `请根据下面的孩子创作记录，帮助家长理解孩子最近在关注什么。请谨慎：不要做医学、心理诊断，不要给孩子贴标签；把“可能存在的问题”和“不正常/异常信号”写成可观察、可温和追问的线索。若出现反复恐惧、被拒绝感、自我伤害、极端暴力、长期睡眠困扰等高关注表达，需要明确提醒家长重点关注；没有明显信号时请返回空数组和 none。

请严格返回 JSON：
{
  "interests": ["兴趣主题"],
  "strengths": ["表达或创作优势"],
  "questions": ["孩子问过或反复靠近的问题"],
  "attentionSignals": ["需要家长关注的异常/不寻常表达信号；没有则返回空数组"],
  "concernLevel": "none | watch | attention",
  "possibleConcerns": ["可能需要家长温和留意的线索"],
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
  const preferred = aiUpstreamJson ? toRuntimeAiUpstream(aiUpstreamJson)?.provider : null;
  const order: Array<'openai' | 'anthropic'> = preferred === 'anthropic' ? ['anthropic', 'openai'] : ['openai', 'anthropic'];

  for (const provider of order) {
    const raw = provider === 'openai' ? await callOpenAIInsight(prompt, aiUpstreamJson) : await callAnthropicInsight(prompt, aiUpstreamJson);
    if (raw) {
      logInfo('parent-insights', `using ${provider} insight provider`);
      return { provider: provider as ParentInsightProvider, insight: sanitizeInsight(raw, fallback) };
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
