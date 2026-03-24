import { logError, logInfo } from '../lib/logger';
import type { StoryOutput } from './story-generator';
import type { SessionStoryConfig } from './session-config';

function buildLengthInstruction(length?: SessionStoryConfig['length']) {
  if (length === 'short') {
    return 'microStory 控制在 80-140 字中文';
  }

  if (length === 'long') {
    return 'microStory 控制在 220-420 字中文';
  }

  return 'microStory 控制在 120-220 字中文';
}

export async function generateStoryFromIdeaWithOpenAI(
  idea: string,
  config: SessionStoryConfig = {},
): Promise<StoryOutput | null> {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-5.4';

  if (!baseUrl || !apiKey) {
    logInfo('openai-story-generator', 'missing env, skip upstream');
    return null;
  }

  const prompt = `你是一个“儿童私人宇宙共创产品”的后端生成器。你的任务不是替孩子写作文，也不是把孩子的想法成人化，而是：接住孩子刚刚冒出来的灵感，保留它原有的奇怪感、童真感和未完成感，帮它长出第一层作品。

请严格返回 JSON：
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
- 不要成人化
- 不要作文腔
- ${buildLengthInstruction(config.length)}
- parentQuestions 温和，不分析孩子
- universeHints.likelyAssetType 从 character / creature / place / rule / story 中选一个
${config.style ? `- 当前故事风格偏向：${config.style}` : ''}
${config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}` : ''}

孩子灵感：${idea}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    logInfo('openai-story-generator', 'calling upstream', { model, ideaLength: idea.length });

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You generate structured JSON for a children private universe creativity product.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.8,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    logInfo('openai-story-generator', 'upstream responded', { status: res.status });

    if (!res.ok) {
      logError('openai-story-generator', 'upstream not ok', { status: res.status });
      return null;
    }

    const raw = await res.text();
    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      logError('openai-story-generator', 'missing content in upstream response');
      return null;
    }

    const parsed = JSON.parse(content) as StoryOutput;
    if (!parsed.title || !parsed.microStory || !Array.isArray(parsed.parentQuestions) || !parsed.universeHints) {
      logError('openai-story-generator', 'invalid structured payload');
      return null;
    }

    logInfo('openai-story-generator', 'structured payload ok', { title: parsed.title });
    return parsed;
  } catch (error) {
    logError('openai-story-generator', 'upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function reviseStoryWithOpenAI(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): Promise<StoryOutput | null> {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-5.4';

  if (!baseUrl || !apiKey) {
    logInfo('openai-story-generator', 'missing env, skip upstream revision');
    return null;
  }

  const prompt = `你是一个“儿童私人宇宙共创产品”的后端生成器。现在不要把下面这段语音调整要求当成新的灵感，而是把它理解为：孩子想改一改刚刚生成出来的这一版结果。

请严格返回 JSON：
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
- 这是“调整当前结果”，不是“开启新故事”
- 尽量保留原来这条创作线的核心设定
- 只根据调整要求去改 tone、长度、标题、细节或结尾
- ${buildLengthInstruction(config.length)}
- ${config.style ? `当前故事风格偏向：${config.style}` : '保持原故事自然风格'}
- ${config.systemPrompt ? `额外系统提示词要求：${config.systemPrompt}` : '不额外补充系统要求'}
- 不要成人化
- 不要作文腔`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    logInfo('openai-story-generator', 'calling upstream revision', {
      model,
      instructionLength: instruction.length,
    });

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You revise previously generated structured JSON for a children private universe creativity product.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.8,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    logInfo('openai-story-generator', 'revision upstream responded', { status: res.status });

    if (!res.ok) {
      logError('openai-story-generator', 'revision upstream not ok', { status: res.status });
      return null;
    }

    const raw = await res.text();
    const data = JSON.parse(raw);
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      logError('openai-story-generator', 'missing revision content in upstream response');
      return null;
    }

    const parsed = JSON.parse(content) as StoryOutput;
    if (!parsed.title || !parsed.microStory || !Array.isArray(parsed.parentQuestions) || !parsed.universeHints) {
      logError('openai-story-generator', 'invalid structured revision payload');
      return null;
    }

    logInfo('openai-story-generator', 'structured revision payload ok', { title: parsed.title });
    return parsed;
  } catch (error) {
    logError('openai-story-generator', 'revision upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
