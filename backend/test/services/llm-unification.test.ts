import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateStoryWithProvider } from '../../src/services/story-provider';
import { streamStoryFromIdeaWithProvider, type StoryStreamEvent } from '../../src/services/streaming-story-generator';
import { CHILD_SAFE_SYSTEM_INSTRUCTION } from '../../src/services/story-safety';

type CapturedRequest = { url: string; headers: http.IncomingHttpHeaders; body: Record<string, unknown> };

const STORY = {
  title: '统一上游',
  sparkSummary: '摘要',
  seedCard: { genre: '童话', protagonist: '小熊', conflict: '找星星', nextStep: '继续' },
  microStory: '小熊在森林里找到了一颗会唱歌的星星。',
  parentQuestions: ['问题一？', '问题二？', '问题三？'],
  universeHints: { likelyAssetType: 'story', possibleTags: ['测试'] },
};

const ENV_KEYS = [
  'OPENAI_BASE_URL', 'OPENAI_API_KEY', 'OPENAI_MODEL',
  'ANTHROPIC_BASE_URL', 'ANTHROPIC_API_KEY', 'CLAUDE_API_KEY', 'ANTHROPIC_MODEL',
  'STORY_AI_PROVIDER', 'AI_STORY_PROVIDER',
] as const;

/** 清空所有上游相关环境变量后只注入本用例需要的，结束时恢复 */
async function withUpstreamEnv(vars: Partial<Record<(typeof ENV_KEYS)[number], string>>, run: () => Promise<void>) {
  const previous = ENV_KEYS.map((key) => process.env[key]);
  ENV_KEYS.forEach((key) => delete process.env[key]);
  Object.assign(process.env, vars);
  try {
    await run();
  } finally {
    ENV_KEYS.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
}

/** 启动假上游，按请求路径返回 handler 的结果，并记录每次请求 */
async function startFakeUpstream(handler: (req: CapturedRequest, res: http.ServerResponse) => void) {
  const requests: CapturedRequest[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const captured = { url: req.url || '', headers: req.headers, body: JSON.parse(raw) as Record<string, unknown> };
      requests.push(captured);
      handler(captured, res);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function anthropicJsonResponse(res: http.ServerResponse) {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ content: [{ type: 'text', text: '```json\n' + JSON.stringify(STORY) + '\n```' }] }));
}

test('Anthropic 结构化生成：走 /v1/messages、带安全指令、使用完整风格描述', async () => {
  const upstream = await startFakeUpstream((_req, res) => anthropicJsonResponse(res));
  try {
    await withUpstreamEnv({ ANTHROPIC_BASE_URL: upstream.baseUrl, ANTHROPIC_API_KEY: 'anthropic-key', STORY_AI_PROVIDER: 'anthropic' }, async () => {
      const result = await generateStoryWithProvider('小熊想找星星', { style: '童话' });
      assert.equal(result.provider, 'anthropic');
      assert.equal(result.story?.title, '统一上游');

      const [request] = upstream.requests;
      assert.equal(request.url, '/v1/messages');
      assert.equal(request.headers['x-api-key'], 'anthropic-key');
      assert.ok(String(request.body.system).startsWith(CHILD_SAFE_SYSTEM_INSTRUCTION));
      const prompt = String((request.body.messages as Array<{ content: string }>)[0].content);
      assert.match(prompt, /安全限制最高优先级/);
      assert.match(prompt, /温柔明亮的童话气质/, 'Anthropic 路径应使用与 OpenAI 一致的完整风格描述');
    });
  } finally {
    await upstream.close();
  }
});

test('照片只发给 OpenAI；回退到 Anthropic 时提示词不应声称附带了照片', async () => {
  const upstream = await startFakeUpstream((_req, res) => anthropicJsonResponse(res));
  try {
    // 只配置 Anthropic：带照片时顺序为 openai → anthropic，OpenAI 未配置被跳过
    await withUpstreamEnv({ ANTHROPIC_BASE_URL: upstream.baseUrl, ANTHROPIC_API_KEY: 'anthropic-key' }, async () => {
      const result = await generateStoryWithProvider('照片里有什么', { referenceImages: [{ path: '/not/exist.png' }] });
      assert.equal(result.provider, 'anthropic');
      const prompt = String((upstream.requests[0].body.messages as Array<{ content: string }>)[0].content);
      assert.doesNotMatch(prompt, /附带了一张或多张照片/);
    });
  } finally {
    await upstream.close();
  }
});

test('流式生成：带安全指令与完整风格描述，并按行解析 NDJSON 事件', async () => {
  const upstream = await startFakeUpstream((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const lines = [
      '{"type":"title","text":"星星之歌"}\n{"type":"summary","text":"小熊找',
      '到星星"}\n{"type":"sentence","text":"小熊走进森林。"}\n',
      '{"type":"sentence","text":"星星在唱歌。"}\n{"type":"question","text":"星星唱了什么？"}\n{"type":"done"}',
    ];
    for (const content of lines) {
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
    }
    res.end('data: [DONE]\n\n');
  });
  try {
    await withUpstreamEnv({ OPENAI_BASE_URL: upstream.baseUrl, OPENAI_API_KEY: 'openai-key' }, async () => {
      const events: StoryStreamEvent[] = [];
      const result = await streamStoryFromIdeaWithProvider('小熊找星星', { style: '温柔睡前' }, (event) => events.push(event));

      assert.equal(result?.provider, 'openai');
      assert.equal(result?.story.title, '星星之歌');
      assert.equal(result?.story.sparkSummary, '小熊找到星星', '跨 SSE 帧被切断的行应正确拼接');
      assert.equal(result?.story.microStory, '小熊走进森林。星星在唱歌。');
      assert.deepEqual(events.map((event) => event.type), ['title', 'summary', 'sentence', 'sentence', 'question', 'done']);

      const messages = upstream.requests[0].body.messages as Array<{ role: string; content: string }>;
      assert.ok(messages[0].content.startsWith(CHILD_SAFE_SYSTEM_INSTRUCTION));
      assert.match(messages[1].content, /安全限制最高优先级/);
      assert.match(messages[1].content, /节奏慢、冲突弱/, '流式路径应使用完整风格描述');
      assert.equal(upstream.requests[0].body.stream, true);
    });
  } finally {
    await upstream.close();
  }
});

/** OpenAI 风格：推送若干行后直接断开连接，模拟上游输出到一半失败 */
function openaiPartialThenDrop(res: http.ServerResponse, lines: string[]) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const content of lines) {
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
  }
  setTimeout(() => res.destroy(), 50);
}

function anthropicStream(res: http.ServerResponse, lines: string[]) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  for (const text of lines) {
    res.write(`data: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text } })}\n\n`);
  }
  res.end();
}

test('流式中途失败切换 provider：先推 reset 撤回半截输出，再输出备用 provider 的完整故事', async () => {
  const openai = await startFakeUpstream((_req, res) =>
    openaiPartialThenDrop(res, ['{"type":"title","text":"半截标题"}\n{"type":"sentence","text":"半截句子。"}\n']),
  );
  const anthropic = await startFakeUpstream((_req, res) =>
    anthropicStream(res, ['{"type":"title","text":"完整标题"}\n', '{"type":"sentence","text":"完整句子。"}\n{"type":"done"}']),
  );
  try {
    await withUpstreamEnv(
      { OPENAI_BASE_URL: openai.baseUrl, OPENAI_API_KEY: 'openai-key', ANTHROPIC_BASE_URL: anthropic.baseUrl, ANTHROPIC_API_KEY: 'anthropic-key' },
      async () => {
        const events: StoryStreamEvent[] = [];
        const result = await streamStoryFromIdeaWithProvider('小熊找星星', {}, (event) => events.push(event));

        assert.equal(result?.provider, 'anthropic');
        assert.equal(result?.story.microStory, '完整句子。', '落库内容只来自成功的 provider');
        assert.deepEqual(events.map((event) => event.type), ['title', 'sentence', 'reset', 'title', 'sentence', 'done']);
      },
    );
  } finally {
    await openai.close();
    await anthropic.close();
  }
});

test('流式全部失败：未输出过内容的尝试不推 reset，输出过半截的尝试推 reset 后返回 null', async () => {
  const openai = await startFakeUpstream((_req, res) => {
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end('{"error":"boom"}');
  });
  const anthropic = await startFakeUpstream((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(`data: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"type":"title","text":"半截"}\n' } })}\n\n`);
    setTimeout(() => res.destroy(), 50);
  });
  try {
    await withUpstreamEnv(
      { OPENAI_BASE_URL: openai.baseUrl, OPENAI_API_KEY: 'openai-key', ANTHROPIC_BASE_URL: anthropic.baseUrl, ANTHROPIC_API_KEY: 'anthropic-key' },
      async () => {
        const events: StoryStreamEvent[] = [];
        const result = await streamStoryFromIdeaWithProvider('小熊找星星', {}, (event) => events.push(event));

        assert.equal(result, null);
        assert.deepEqual(events.map((event) => event.type), ['title', 'reset'], '返回 null 时客户端视图应已被撤回干净');
      },
    );
  } finally {
    await openai.close();
    await anthropic.close();
  }
});

test('没有任何上游配置时返回 fallback，交由本地兜底生成', async () => {
  await withUpstreamEnv({}, async () => {
    const result = await generateStoryWithProvider('我想变成机器人去看别的星球');
    assert.deepEqual(result, { provider: 'fallback', story: null });
  });
});
