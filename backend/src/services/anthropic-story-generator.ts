import { logError, logInfo } from '../lib/logger';
import type { StoryOutput } from './story-generator';
import type { SessionStoryConfig } from './session-config';
import { formatSessionContextTurns } from './session-context';
import { CHILD_SAFE_PROMPT_REQUIREMENTS, CHILD_SAFE_SYSTEM_INSTRUCTION } from './story-safety';

function getAnthropicConfig(config: SessionStoryConfig = {}) {
  const upstream = config.aiUpstream?.provider === 'anthropic' ? config.aiUpstream : undefined;
  const apiKey = upstream?.apiKey || process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  const baseUrl = (upstream?.baseUrl || process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const model = upstream?.model || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';
  const timeoutMs = Number(process.env.ANTHROPIC_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 60000);
  return { apiKey, baseUrl, model, timeoutMs };
}

function buildAnthropicMessagesUrl(baseUrl: string) {
  return baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
}

function buildLengthInstruction(length?: SessionStoryConfig['length']) {
  if (length === 'short') return 'microStory 控制在 80-140 字中文';
  if (length === 'long') return 'microStory 控制在 220-420 字中文';
  return 'microStory 控制在 120-220 字中文';
}

function buildStyleInstruction(style?: string) {
  if (!style) return '根据孩子输入自动判断故事风格，优先保留童真、温柔和可继续生长的感觉。';
  if (style === '科普') return '整体偏科普故事：围绕自然、身体、宇宙、生活常识或简单科学原理展开，把知识点讲准确、具体、容易懂，同时保留故事感和童趣。';
  return `当前故事风格偏向：${style}。请围绕这个风格组织语气、意象和情节，同时保持适合儿童。`;
}

function extractJsonObject(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1]?.trim();
  const candidate = fenced || trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  return start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
}

function validateStoryOutput(parsed: StoryOutput) {
  return Boolean(parsed.title && parsed.microStory && Array.isArray(parsed.parentQuestions) && parsed.universeHints);
}

function buildStoryPrompt(idea: string, config: SessionStoryConfig = {}) {
  const historyBlock = formatSessionContextTurns(config.contextTurns);
  return `你是一个“儿童私人宇宙共创产品”的后端生成器。你的任务不是替孩子写作文，也不是把孩子的想法成人化，而是：接住孩子刚刚冒出来的灵感，保留它原有的奇怪感、童真感和未完成感，帮它长出第一层作品。

请严格只返回 JSON，不要 Markdown：
{
  "title": "",
  "sparkSummary": "",
  "seedCard": {
    "genre": "",
    "protagonist": "",
    "conflict": "",
    "nextStep": ""
  },
  "microStory": "",
  "parentQuestions": ["", "", ""],
  "universeHints": {
    "likelyAssetType": "",
    "possibleTags": ["", "", ""]
  }
}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 不要成人化
- 不要作文腔
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
- parentQuestions 温和，不分析孩子
- universeHints.likelyAssetType 从 character / creature / place / rule / story 中选一个
- 如果提供了同一创作线的历史上下文，本次必须接着历史设定、人物、地点和上一版故事推进，不要把本次输入当成全新的无关故事
${config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}` : ''}

${historyBlock ? `同一创作线历史上下文（按时间顺序）：\n${historyBlock}\n` : ''}

孩子灵感：${idea}`;
}

function buildRevisionPrompt(currentStory: StoryOutput, instruction: string, config: SessionStoryConfig = {}) {
  return `你是一个“儿童私人宇宙共创产品”的后端生成器。现在不要把下面这段语音调整要求当成新的灵感，而是把它理解为：孩子想改一改刚刚生成出来的这一版结果。

请严格只返回 JSON，不要 Markdown：
{
  "title": "",
  "sparkSummary": "",
  "seedCard": {
    "genre": "",
    "protagonist": "",
    "conflict": "",
    "nextStep": ""
  },
  "microStory": "",
  "parentQuestions": ["", "", ""],
  "universeHints": {
    "likelyAssetType": "",
    "possibleTags": ["", "", ""]
  }
}

当前结果：
${JSON.stringify(currentStory, null, 2)}

本次调整要求：
${instruction}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 这是“调整当前结果”，不是“开启新故事”
- 尽量保留原来这条创作线的核心设定
- 只根据调整要求去改 tone、长度、标题、细节或结尾
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
- ${config.systemPrompt ? `额外系统提示词要求：${config.systemPrompt}` : '不额外补充系统要求'}
- 不要成人化
- 不要作文腔`;
}

async function callAnthropicJson(prompt: string, config: SessionStoryConfig, logScope: string, extra: Record<string, unknown>) {
  const { apiKey, baseUrl, model, timeoutMs } = getAnthropicConfig(config);
  if (!apiKey) {
    logInfo('anthropic-story-generator', 'missing env, skip anthropic');
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    logInfo('anthropic-story-generator', logScope, { model, ...extra });
    const res = await fetch(buildAnthropicMessagesUrl(baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: Number(process.env.ANTHROPIC_MAX_TOKENS || 1800),
        temperature: 0.8,
        system: `${CHILD_SAFE_SYSTEM_INSTRUCTION} You generate structured JSON for a children private universe creativity product. Always write Chinese text in Simplified Chinese, never Traditional Chinese. Output valid JSON only. Do not use literal ASCII double quotes inside JSON string values; use Chinese corner quotes instead.`,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });

    logInfo('anthropic-story-generator', 'upstream responded', { status: res.status });
    if (!res.ok) {
      logError('anthropic-story-generator', 'upstream not ok', { status: res.status, body: (await res.text()).slice(0, 300) });
      return null;
    }

    const data = await res.json() as { content?: Array<{ type?: string; text?: string }> };
    const content = data.content?.map((part) => part.type === 'text' ? part.text || '' : '').join('').trim();
    if (!content) {
      logError('anthropic-story-generator', 'missing content in upstream response');
      return null;
    }

    const parsed = JSON.parse(extractJsonObject(content)) as StoryOutput;
    if (!validateStoryOutput(parsed)) {
      logError('anthropic-story-generator', 'invalid structured payload');
      return null;
    }

    logInfo('anthropic-story-generator', 'structured payload ok', { title: parsed.title });
    return parsed;
  } catch (error) {
    logError('anthropic-story-generator', 'upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateStoryFromIdeaWithAnthropic(
  idea: string,
  config: SessionStoryConfig = {},
): Promise<StoryOutput | null> {
  return callAnthropicJson(buildStoryPrompt(idea, config), config, 'calling upstream', { ideaLength: idea.length });
}

export async function reviseStoryWithAnthropic(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): Promise<StoryOutput | null> {
  return callAnthropicJson(buildRevisionPrompt(currentStory, instruction, config), config, 'calling upstream revision', { instructionLength: instruction.length });
}
