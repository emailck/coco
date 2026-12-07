import fs from 'node:fs';
import { logError, logInfo } from '../lib/logger';
import type { StoryAiUpstreamConfig, StoryReferenceImage } from './session-config';

/**
 * 大模型传输层：统一处理上游解析、超时与取消、OpenAI 兼容 / Anthropic Messages 两种协议，
 * 以及流式 SSE 解析。业务层（故事、家长洞察）只负责提示词和结果解析。
 */

export type LlmProvider = 'openai' | 'anthropic';

export type LlmUpstream = {
  provider: LlmProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

export type LlmRequest = {
  system: string;
  prompt: string;
  /** 仅 OpenAI 兼容接口会附带图片；Anthropic 路径当前未接入图片 */
  images?: StoryReferenceImage[];
  temperature: number;
  /** Anthropic 必填；缺省取 ANTHROPIC_MAX_TOKENS 或 1800 */
  maxTokens?: number;
  /** OpenAI 非流式调用时启用 response_format=json_object */
  jsonMode?: boolean;
  /** 外部取消信号（如客户端断开），与超时合并 */
  signal?: AbortSignal;
};

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  openai: 'gpt-5.4',
  anthropic: 'claude-sonnet-4-6',
};

const LOG_SCOPE = 'llm-client';

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, '');
}

/**
 * 解析某个 provider 的上游配置。
 * 账号/请求级设置只在其 provider 与目标一致时生效；空字段回落到 .env；缺少必需配置时返回 null。
 */
export function resolveLlmUpstream(provider: LlmProvider, override?: StoryAiUpstreamConfig): LlmUpstream | null {
  const custom = override?.provider === provider ? override : undefined;

  if (provider === 'openai') {
    const baseUrl = custom?.baseUrl || process.env.OPENAI_BASE_URL;
    const apiKey = custom?.apiKey || process.env.OPENAI_API_KEY;
    if (!baseUrl || !apiKey) return null;
    return {
      provider,
      baseUrl: trimTrailingSlash(baseUrl),
      apiKey,
      model: custom?.model || process.env.OPENAI_MODEL || DEFAULT_MODELS.openai,
      timeoutMs: Number(process.env.OPENAI_TIMEOUT_MS || 60000),
    };
  }

  const apiKey = custom?.apiKey || process.env.ANTHROPIC_API_KEY || process.env.CLAUDE_API_KEY;
  if (!apiKey) return null;
  return {
    provider,
    baseUrl: trimTrailingSlash(custom?.baseUrl || process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com'),
    apiKey,
    model: custom?.model || process.env.ANTHROPIC_MODEL || DEFAULT_MODELS.anthropic,
    timeoutMs: Number(process.env.ANTHROPIC_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 60000),
  };
}

/** 从模型输出中提取 JSON 对象文本，兼容 ```json 代码块和前后多余文字 */
export function extractJsonObject(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1]?.trim();
  const candidate = fenced || trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  return start >= 0 && end > start ? candidate.slice(start, end + 1) : candidate;
}

function buildImageDataUrl(image: StoryReferenceImage) {
  try {
    if (!image.path || !fs.existsSync(image.path)) return null;
    const mimeType = image.mimeType || (image.path.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    return `data:${mimeType};base64,${fs.readFileSync(image.path).toString('base64')}`;
  } catch (error) {
    logError(LOG_SCOPE, 'failed to read reference image', error);
    return null;
  }
}

function buildOpenAIUserContent(prompt: string, images?: StoryReferenceImage[]) {
  const imageParts = (images || [])
    .slice(-3)
    .map(buildImageDataUrl)
    .filter((item): item is string => Boolean(item))
    .map((url) => ({ type: 'image_url', image_url: { url } }));
  return imageParts.length ? [{ type: 'text', text: prompt }, ...imageParts] : prompt;
}

function buildHttpRequest(upstream: LlmUpstream, request: LlmRequest, stream: boolean) {
  if (upstream.provider === 'openai') {
    return {
      url: `${upstream.baseUrl}/chat/completions`,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${upstream.apiKey}` },
      body: {
        model: upstream.model,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: buildOpenAIUserContent(request.prompt, request.images) },
        ],
        temperature: request.temperature,
        ...(stream ? { stream: true } : request.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      },
    };
  }

  return {
    url: upstream.baseUrl.endsWith('/v1') ? `${upstream.baseUrl}/messages` : `${upstream.baseUrl}/v1/messages`,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': upstream.apiKey,
      'anthropic-version': process.env.ANTHROPIC_VERSION || '2023-06-01',
    },
    body: {
      model: upstream.model,
      max_tokens: request.maxTokens ?? Number(process.env.ANTHROPIC_MAX_TOKENS || 1800),
      temperature: request.temperature,
      system: request.system,
      messages: [{ role: 'user', content: request.prompt }],
      ...(stream ? { stream: true } : {}),
    },
  };
}

/** 合并"超时"与"外部取消"两种来源 */
function createRequestAbort(timeoutMs: number, external?: AbortSignal) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromExternal = () => controller.abort();
  external?.addEventListener('abort', abortFromExternal, { once: true });
  return {
    signal: controller.signal,
    cleanup() {
      clearTimeout(timeout);
      external?.removeEventListener('abort', abortFromExternal);
    },
  };
}

async function sendRequest(upstream: LlmUpstream, request: LlmRequest, stream: boolean, signal: AbortSignal) {
  const http = buildHttpRequest(upstream, request, stream);
  logInfo(LOG_SCOPE, stream ? 'calling upstream stream' : 'calling upstream', {
    provider: upstream.provider,
    model: upstream.model,
    promptLength: request.prompt.length,
  });
  const response = await fetch(http.url, { method: 'POST', headers: http.headers, body: JSON.stringify(http.body), signal });
  logInfo(LOG_SCOPE, 'upstream responded', { provider: upstream.provider, status: response.status });
  if (!response.ok) {
    logError(LOG_SCOPE, 'upstream not ok', { provider: upstream.provider, status: response.status, body: (await response.text()).slice(0, 300) });
    return null;
  }
  return response;
}

function logFailure(upstream: LlmUpstream, request: LlmRequest, error: unknown) {
  if (request.signal?.aborted) {
    logInfo(LOG_SCOPE, 'request cancelled by caller', { provider: upstream.provider, model: upstream.model });
  } else {
    logError(LOG_SCOPE, 'upstream exception', { provider: upstream.provider, error });
  }
}

/** 非流式调用，返回模型输出文本；HTTP 失败、超时、取消或无内容时返回 null（均已记录日志） */
export async function completeLlmText(upstream: LlmUpstream, request: LlmRequest): Promise<string | null> {
  if (request.signal?.aborted) return null;
  const abort = createRequestAbort(upstream.timeoutMs, request.signal);
  try {
    const response = await sendRequest(upstream, request, false, abort.signal);
    if (!response) return null;

    const data = await response.json() as {
      choices?: Array<{ message?: { content?: string } }>;
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = upstream.provider === 'openai'
      ? data.choices?.[0]?.message?.content
      : data.content?.map((part) => part.type === 'text' ? part.text || '' : '').join('');
    if (!text?.trim()) {
      logError(LOG_SCOPE, 'missing content in upstream response', { provider: upstream.provider });
      return null;
    }
    return text.trim();
  } catch (error) {
    logFailure(upstream, request, error);
    return null;
  } finally {
    abort.cleanup();
  }
}

function extractStreamDelta(provider: LlmProvider, chunk: unknown) {
  if (provider === 'openai') {
    const data = chunk as { choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }> };
    return data.choices?.[0]?.delta?.content || data.choices?.[0]?.message?.content || '';
  }
  const data = chunk as { type?: string; delta?: { type?: string; text?: string } };
  return data.type === 'content_block_delta' && data.delta?.type === 'text_delta' ? data.delta.text || '' : '';
}

/**
 * 流式调用，按到达顺序回调模型输出的文本增量。
 * 上游完整结束返回 true；HTTP 失败、超时、取消或解析异常返回 false（均已记录日志）。
 */
export async function streamLlmText(upstream: LlmUpstream, request: LlmRequest, onText: (delta: string) => void): Promise<boolean> {
  if (request.signal?.aborted) return false;
  const abort = createRequestAbort(upstream.timeoutMs, request.signal);
  try {
    const response = await sendRequest(upstream, request, true, abort.signal);
    if (!response?.body) return false;

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const frames = sseBuffer.split('\n\n');
      sseBuffer = frames.pop() || '';

      for (const frame of frames) {
        for (const line of frame.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          const delta = extractStreamDelta(upstream.provider, JSON.parse(payload));
          if (delta) onText(delta);
        }
      }
    }
    return true;
  } catch (error) {
    logFailure(upstream, request, error);
    return false;
  } finally {
    abort.cleanup();
  }
}
