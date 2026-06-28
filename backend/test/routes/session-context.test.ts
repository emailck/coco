import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import Fastify from 'fastify';
import app from '../../src/app';
import { createAuthenticatedUser } from '../auth-helper';

function openAiStoryPayload(title: string) {
  return {
    title,
    sparkSummary: `${title} 的摘要`,
    seedCard: {
      genre: '奇幻 / 冒险',
      protagonist: '一个孩子',
      conflict: '一个还没有解开的秘密',
      nextStep: '继续往前走',
    },
    microStory: `${title} 的正文。`,
    parentQuestions: ['你还想让谁出现？', '这个地方藏着什么？', '下一步要去哪里？'],
    universeHints: {
      likelyAssetType: 'story',
      possibleTags: ['续写', '上下文', '创作线'],
    },
  };
}

async function withFakeOpenAI(run: (baseUrl: string, prompts: string[]) => Promise<void>) {
  const prompts: string[] = [];
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.url !== '/chat/completions') {
      res.writeHead(404).end();
      return;
    }

    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      const body = JSON.parse(raw) as { messages?: Array<{ role: string; content: string }> };
      const prompt = body.messages?.find((message) => message.role === 'user')?.content || '';
      prompts.push(prompt);
      const story = openAiStoryPayload(prompts.length === 1 ? '操场下面的龙' : '守门的龙');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(story) } }] }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  const previousBaseUrl = process.env.OPENAI_BASE_URL;
  const previousApiKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.OPENAI_MODEL;
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_MODEL = 'test-model';

  try {
    await run(process.env.OPENAI_BASE_URL, prompts);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    if (previousBaseUrl === undefined) delete process.env.OPENAI_BASE_URL;
    else process.env.OPENAI_BASE_URL = previousBaseUrl;
    if (previousApiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousApiKey;
    if (previousModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = previousModel;
  }
}

test('POST /contexts/:id/messages sends same-session history into story generation', async () => {
  await withFakeOpenAI(async (_baseUrl, prompts) => {
    const fastify = Fastify();
    await fastify.register(app);
    const auth = await createAuthenticatedUser(fastify);

    const createRes = await fastify.inject({
      method: 'POST',
      url: '/contexts',
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
      payload: {
        childId: 'child-context-history',
        text: '我觉得操场下面住着一只龙。',
      },
    });

    assert.equal(createRes.statusCode, 200);
    const created = createRes.json();

    const appendRes = await fastify.inject({
      method: 'POST',
      url: `/contexts/${created.contextId}/messages`,
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
      payload: {
        text: '它不是坏的，它在守着一个门。',
      },
    });

    assert.equal(appendRes.statusCode, 200);
    assert.equal(prompts.length, 2);
    assert.match(prompts[1], /同一创作线历史上下文/);
    assert.match(prompts[1], /操场下面住着一只龙/);
    assert.match(prompts[1], /上一版生成/);
    assert.match(prompts[1], /操场下面的龙 的正文/);
    assert.match(prompts[1], /孩子灵感：它不是坏的，它在守着一个门。/);

    const detailRes = await fastify.inject({
      method: 'GET',
      url: `/contexts/${created.contextId}`,
      headers: {
        authorization: `Bearer ${auth.token}`,
      },
    });

    assert.equal(detailRes.statusCode, 200);
    const detail = detailRes.json();
    assert.equal(detail.session.configJson.contextTurns, undefined);
    assert.equal(detail.generatedItems.at(-1).title, '守门的龙');

    await fastify.close();
  });
});
