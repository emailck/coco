import fs from 'node:fs';
import { logError, logInfo } from '../lib/logger';
import type { StoryOutput } from './story-generator';
import type { SessionStoryConfig, StoryReferenceImage } from './session-config';
import { formatSessionContextTurns } from './session-context';
import { CHILD_SAFE_PROMPT_REQUIREMENTS, CHILD_SAFE_SYSTEM_INSTRUCTION } from './story-safety';

function buildStyleInstruction(style?: string) {
  if (!style) {
    return '根据孩子输入自动判断故事风格，优先保留童真、温柔和可继续生长的感觉。';
  }

  if (style === '童话') {
    return '整体写成温柔明亮的童话气质，多用小动物、森林、发光道具、轻巧魔法，不要黑暗惊悚。';
  }

  if (style === '奇幻冒险') {
    return '整体偏奇幻冒险：有伙伴同行、任务挑战和探索感，但风险可控，不制造恐怖压迫。';
  }

  if (style === '科幻启蒙') {
    return '整体偏科幻启蒙：出现机器人、星球、飞船、未来想象，但表达要具体易懂，适合孩子。';
  }

  if (style === '科普') {
    return '整体偏科普故事：围绕自然、身体、宇宙、生活常识或简单科学原理展开，把知识点讲准确、具体、容易懂，同时保留故事感和童趣。';
  }

  if (style === '动物朋友') {
    return '整体偏动物朋友：小动物做主角，突出友谊、陪伴、互相帮助和被理解的感觉。';
  }

  if (style === '生活成长') {
    return '整体偏生活成长：围绕上学、交朋友、害怕、勇敢、分享等日常成长议题，保持温和。';
  }

  if (style === '温柔睡前') {
    return '整体偏温柔睡前：节奏慢、冲突弱、语言轻柔安静，适合临睡前听。';
  }

  return `当前故事风格偏向：${style}。请围绕这个风格组织语气、意象和情节，同时保持适合儿童。`;
}


function buildImageDataUrl(image: StoryReferenceImage) {
  try {
    if (!image.path || !fs.existsSync(image.path)) return null;
    const mimeType = image.mimeType || (image.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    const base64 = fs.readFileSync(image.path).toString('base64');
    return 'data:' + mimeType + ';base64,' + base64;
  } catch (error) {
    logError('openai-story-generator', 'failed to read reference image', error);
    return null;
  }
}

function buildReferenceImageInstruction(images?: StoryReferenceImage[]) {
  if (!images?.length) return '';
  return '- 用户这次附带了一张或多张照片。请先理解照片里的主体、场景、颜色、动作和可见文字，再结合孩子输入生成故事；不要凭空断言照片里看不清的身份、隐私或地点。';
}

function buildOpenAIUserContent(prompt: string, images?: StoryReferenceImage[]) {
  const imageParts = (images || [])
    .slice(-3)
    .map(buildImageDataUrl)
    .filter((item): item is string => Boolean(item))
    .map((imageUrl) => ({ type: 'image_url', image_url: { url: imageUrl } }));

  if (imageParts.length === 0) return prompt;
  return [{ type: 'text', text: prompt }, ...imageParts];
}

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
  const upstream = config.aiUpstream?.provider === 'openai' ? config.aiUpstream : undefined;
  const baseUrl = upstream?.baseUrl || process.env.OPENAI_BASE_URL;
  const apiKey = upstream?.apiKey || process.env.OPENAI_API_KEY;
  const model = upstream?.model || process.env.OPENAI_MODEL || 'gpt-5.4';

  if (!baseUrl || !apiKey) {
    logInfo('openai-story-generator', 'missing env, skip upstream');
    return null;
  }

  const historyBlock = formatSessionContextTurns(config.contextTurns);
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
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- 不要成人化
- 不要作文腔
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
${buildReferenceImageInstruction(config.referenceImages)}
- parentQuestions 温和，不分析孩子
- universeHints.likelyAssetType 从 character / creature / place / rule / story 中选一个
- 如果提供了同一创作线的历史上下文，本次必须接着历史设定、人物、地点和上一版故事推进，不要把本次输入当成全新的无关故事
${config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}` : ''}

${historyBlock ? `同一创作线历史上下文（按时间顺序）：\n${historyBlock}\n` : ''}

孩子灵感：${idea}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TIMEOUT_MS || 60000));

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
          { role: 'system', content: `${CHILD_SAFE_SYSTEM_INSTRUCTION} You generate structured JSON for a children private universe creativity product. Always write Chinese text in Simplified Chinese, never Traditional Chinese.` },
          { role: 'user', content: buildOpenAIUserContent(prompt, config.referenceImages) },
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
  const upstream = config.aiUpstream?.provider === 'openai' ? config.aiUpstream : undefined;
  const baseUrl = upstream?.baseUrl || process.env.OPENAI_BASE_URL;
  const apiKey = upstream?.apiKey || process.env.OPENAI_API_KEY;
  const model = upstream?.model || process.env.OPENAI_MODEL || 'gpt-5.4';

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
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- 这是“调整当前结果”，不是“开启新故事”
- 尽量保留原来这条创作线的核心设定
- 只根据调整要求去改 tone、长度、标题、细节或结尾
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
- ${config.systemPrompt ? `额外系统提示词要求：${config.systemPrompt}` : '不额外补充系统要求'}
- 不要成人化
- 不要作文腔`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TIMEOUT_MS || 60000));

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
          { role: 'system', content: `${CHILD_SAFE_SYSTEM_INSTRUCTION} You revise previously generated structured JSON for a children private universe creativity product. Always write Chinese text in Simplified Chinese, never Traditional Chinese.` },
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
