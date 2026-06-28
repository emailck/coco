import fs from 'node:fs';
import { logError, logInfo } from '../lib/logger';
import type { SessionStoryConfig, StoryReferenceImage } from './session-config';
import { formatSessionContextTurns } from './session-context';
import type { StoryOutput } from './story-generator';
import { CHILD_SAFE_PROMPT_REQUIREMENTS, CHILD_SAFE_SYSTEM_INSTRUCTION } from './story-safety';

export type StoryStreamEvent =
  | { type: 'title'; text: string }
  | { type: 'summary'; text: string }
  | { type: 'sentence'; text: string }
  | { type: 'question'; text: string }
  | { type: 'done' };


function buildImageDataUrl(image: StoryReferenceImage) {
  try {
    if (!image.path || !fs.existsSync(image.path)) return null;
    const mimeType = image.mimeType || (image.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    const base64 = fs.readFileSync(image.path).toString('base64');
    return 'data:' + mimeType + ';base64,' + base64;
  } catch (error) {
    logError('streaming-story-generator', 'failed to read reference image', error);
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
  if (length === 'short') return '故事正文分 3-5 句，每句 15-35 个中文字符';
  if (length === 'long') return '故事正文分 8-12 句，每句 15-45 个中文字符';
  return '故事正文分 5-8 句，每句 15-40 个中文字符';
}

function buildStyleInstruction(style?: string) {
  if (!style) return '根据孩子输入自动判断故事风格，优先保留童真、温柔和可继续生长的感觉。';
  if (style === '科普') return '整体偏科普故事：围绕自然、身体、宇宙、生活常识或简单科学原理展开，把知识点讲准确、具体、容易懂，同时保留故事感和童趣。';
  return `当前故事风格偏向：${style}。请围绕这个风格组织语气、意象和情节，同时保持适合儿童。`;
}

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

function extractContentDelta(chunk: unknown) {
  const data = chunk as { choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }> };
  return data.choices?.[0]?.delta?.content || data.choices?.[0]?.message?.content || '';
}

function extractAnthropicContentDelta(chunk: unknown) {
  const data = chunk as { type?: string; delta?: { type?: string; text?: string } };
  return data.type === 'content_block_delta' && data.delta?.type === 'text_delta' ? data.delta.text || '' : '';
}

function buildAnthropicMessagesUrl(baseUrl: string) {
  return baseUrl.endsWith('/v1') ? `${baseUrl}/messages` : `${baseUrl}/v1/messages`;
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

export async function streamStoryFromIdeaWithOpenAI(
  idea: string,
  config: SessionStoryConfig,
  onEvent: (event: StoryStreamEvent) => void,
): Promise<{ provider: 'openai' | 'fallback'; story: StoryOutput } | null> {
  const upstream = config.aiUpstream?.provider === 'openai' ? config.aiUpstream : undefined;
  const baseUrl = upstream?.baseUrl || process.env.OPENAI_BASE_URL;
  const apiKey = upstream?.apiKey || process.env.OPENAI_API_KEY;
  const model = upstream?.model || process.env.OPENAI_MODEL || 'gpt-5.4';

  if (!baseUrl || !apiKey) {
    return null;
  }

  const historyBlock = formatSessionContextTurns(config.contextTurns);
  const prompt = `你是儿童私人宇宙共创产品的流式故事生成器。

请不要返回 Markdown，不要返回完整 JSON 对象。
你必须逐行输出 NDJSON，每行都是一个 JSON 对象，并严格按这个顺序：
{"type":"title","text":"标题"}
{"type":"summary","text":"一句简短总结"}
{"type":"sentence","text":"第一句故事正文"}
{"type":"sentence","text":"第二句故事正文"}
...继续逐句输出...
{"type":"question","text":"给家长和孩子的温和问题1"}
{"type":"question","text":"给家长和孩子的温和问题2"}
{"type":"question","text":"给家长和孩子的温和问题3"}
{"type":"done"}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 每个 sentence 必须是完整一句话，适合直接拿去 TTS 播放
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
${buildReferenceImageInstruction(config.referenceImages)}
- 如果提供了同一创作线的历史上下文，本次必须接着历史设定、人物、地点和上一版故事推进，不要把本次输入当成全新的无关故事
- 不要成人化，不要作文腔
- 问题要温和，不分析孩子
${config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}` : ''}

${historyBlock ? `同一创作线历史上下文（按时间顺序）：\n${historyBlock}\n` : ''}

孩子灵感：${idea}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.OPENAI_TIMEOUT_MS || 60000));
  const events: StoryStreamEvent[] = [];

  try {
    logInfo('streaming-story-generator', 'calling upstream stream', { model, ideaLength: idea.length });
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: `${CHILD_SAFE_SYSTEM_INSTRUCTION} Output only NDJSON lines. Every sentence event must contain one complete Simplified Chinese sentence.` },
          { role: 'user', content: buildOpenAIUserContent(prompt, config.referenceImages) },
        ],
        temperature: 0.8,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      logError('streaming-story-generator', 'stream upstream not ok', { status: response.status });
      return null;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';
    let contentBuffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const frames = sseBuffer.split('\n\n');
      sseBuffer = frames.pop() || '';

      for (const frame of frames) {
        const dataLines = frame
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());

        for (const dataLine of dataLines) {
          if (!dataLine || dataLine === '[DONE]') continue;
          const chunk = JSON.parse(dataLine) as unknown;
          contentBuffer += extractContentDelta(chunk);

          const lines = contentBuffer.split('\n');
          contentBuffer = lines.pop() || '';
          for (const line of lines) {
            const event = parseStreamLine(line);
            if (!event) continue;
            events.push(event);
            onEvent(event);
          }
        }
      }
    }

    const finalEvent = parseStreamLine(contentBuffer);
    if (finalEvent) {
      events.push(finalEvent);
      onEvent(finalEvent);
    }

    const story = buildStoryFromStreamEvents(events);
    if (!story.title || !story.microStory) {
      logError('streaming-story-generator', 'stream produced incomplete story');
      return null;
    }

    logInfo('streaming-story-generator', 'stream story ok', { title: story.title, sentenceCount: events.filter((event) => event.type === 'sentence').length });
    return { provider: 'openai', story };
  } catch (error) {
    logError('streaming-story-generator', 'stream upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function streamStoryFromIdeaWithAnthropic(
  idea: string,
  config: SessionStoryConfig,
  onEvent: (event: StoryStreamEvent) => void,
): Promise<{ provider: 'anthropic'; story: StoryOutput } | null> {
  const upstream = config.aiUpstream?.provider === 'anthropic' ? config.aiUpstream : undefined;
  const apiKey = upstream?.apiKey || process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  const baseUrl = (upstream?.baseUrl || process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const model = upstream?.model || process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

  if (!apiKey) return null;

  const historyBlock = formatSessionContextTurns(config.contextTurns);
  const prompt = `你是儿童私人宇宙共创产品的流式故事生成器。

请不要返回 Markdown，不要返回完整 JSON 对象。
你必须逐行输出 NDJSON，每行都是一个 JSON 对象，并严格按这个顺序：
{"type":"title","text":"标题"}
{"type":"summary","text":"一句简短总结"}
{"type":"sentence","text":"第一句故事正文"}
{"type":"sentence","text":"第二句故事正文"}
...继续逐句输出...
{"type":"question","text":"给家长和孩子的温和问题1"}
{"type":"question","text":"给家长和孩子的温和问题2"}
{"type":"question","text":"给家长和孩子的温和问题3"}
{"type":"done"}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 每个 sentence 必须是完整一句话，适合直接拿去 TTS 播放
- ${buildLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
- 如果提供了同一创作线的历史上下文，本次必须接着历史设定、人物、地点和上一版故事推进，不要把本次输入当成全新的无关故事
- 不要成人化，不要作文腔
- 问题要温和，不分析孩子
${config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}` : ''}

${historyBlock ? `同一创作线历史上下文（按时间顺序）：\n${historyBlock}\n` : ''}

孩子灵感：${idea}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.ANTHROPIC_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 60000));
  const events: StoryStreamEvent[] = [];

  try {
    logInfo('streaming-story-generator', 'calling anthropic upstream stream', { model, ideaLength: idea.length });
    const response = await fetch(buildAnthropicMessagesUrl(baseUrl), {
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
        stream: true,
        system: `${CHILD_SAFE_SYSTEM_INSTRUCTION} Output only valid NDJSON lines. Every sentence event must contain one complete Simplified Chinese sentence. Do not use literal ASCII double quotes inside JSON string values; use Chinese corner quotes instead.`,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      logError('streaming-story-generator', 'anthropic stream upstream not ok', { status: response.status });
      return null;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';
    let contentBuffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const frames = sseBuffer.split('\n\n');
      sseBuffer = frames.pop() || '';

      for (const frame of frames) {
        const dataLines = frame
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());

        for (const dataLine of dataLines) {
          if (!dataLine) continue;
          const chunk = JSON.parse(dataLine) as unknown;
          contentBuffer += extractAnthropicContentDelta(chunk);

          const lines = contentBuffer.split('\n');
          contentBuffer = lines.pop() || '';
          for (const line of lines) {
            const event = parseStreamLine(line);
            if (!event) continue;
            events.push(event);
            onEvent(event);
          }
        }
      }
    }

    const finalEvent = parseStreamLine(contentBuffer);
    if (finalEvent) {
      events.push(finalEvent);
      onEvent(finalEvent);
    }

    const story = buildStoryFromStreamEvents(events);
    if (!story.title || !story.microStory) {
      logError('streaming-story-generator', 'anthropic stream produced incomplete story');
      return null;
    }

    logInfo('streaming-story-generator', 'anthropic stream story ok', { title: story.title, sentenceCount: events.filter((event) => event.type === 'sentence').length });
    return { provider: 'anthropic', story };
  } catch (error) {
    logError('streaming-story-generator', 'anthropic stream upstream exception', error);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function streamStoryFromIdeaWithProvider(
  idea: string,
  config: SessionStoryConfig,
  onEvent: (event: StoryStreamEvent) => void,
): Promise<{ provider: 'openai' | 'anthropic' | 'fallback'; story: StoryOutput } | null> {
  const configured = (config.aiUpstream?.provider || process.env.STORY_AI_PROVIDER || process.env.AI_STORY_PROVIDER || 'openai').trim().toLowerCase();
  const order: Array<'anthropic' | 'openai'> = config.referenceImages?.length
    ? ['openai', 'anthropic']
    : configured === 'anthropic' || configured === 'claude' || configured === 'auto'
      ? ['anthropic', 'openai']
      : ['openai', 'anthropic'];

  for (const provider of order) {
    const result = provider === 'anthropic'
      ? await streamStoryFromIdeaWithAnthropic(idea, config, onEvent)
      : await streamStoryFromIdeaWithOpenAI(idea, config, onEvent);
    if (result) return result;
  }

  return null;
}
