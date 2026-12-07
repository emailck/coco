import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import Fastify from 'fastify';
import app from '../../src/app';
import { prisma } from '../../src/lib/db';
import { createAuthenticatedUser } from '../auth-helper';
import { withMockOpenAITranscription } from '../transcription-helper';

type StreamEvent = { event: string; data?: Record<string, unknown>; error?: string };

function parseNdjson(payload: string): StreamEvent[] {
  return payload.split('\n').filter(Boolean).map((line) => JSON.parse(line) as StreamEvent);
}

async function createApp() {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createAuthenticatedUser(fastify);
  return { fastify, auth };
}

test('文字流式续写在上游不可用时兜底生成，并拆句补推完整事件', async () => {
  const { fastify, auth } = await createApp();
  const session = await prisma.creativeSession.create({ data: { userId: auth.user.id, childId: 'child-stream-fallback' } });

  const res = await fastify.inject({
    method: 'POST',
    url: `/contexts/${session.id}/messages/stream`,
    headers: { authorization: `Bearer ${auth.token}` },
    payload: { text: '月亮上有一只兔子在种胡萝卜' },
  });

  assert.equal(res.statusCode, 200);
  const events = parseNdjson(res.payload);
  const storyTypes = events.filter((item) => item.event === 'story').map((item) => item.data?.type);
  assert.ok(storyTypes.includes('title'));
  assert.ok(storyTypes.includes('sentence'));
  assert.ok(storyTypes.includes('question'));

  const done = events.at(-1);
  assert.equal(done?.event, 'done');
  assert.equal(done?.data?.storyProvider, 'fallback');

  const saved = await prisma.generatedItem.findUnique({ where: { id: done?.data?.generatedId as string } });
  assert.equal(saved?.contextId, session.id);
  const updated = await prisma.creativeSession.findUnique({ where: { id: session.id } });
  assert.equal(updated?.title, done?.data?.title);

  await fastify.close();
});

test('语音流式创作：先推 transcript，再推故事事件，最后 done', async () => {
  await withMockOpenAITranscription('一只会唱歌的鲸鱼', async () => {
    const { fastify, auth } = await createApp();

    const res = await fastify.inject({
      method: 'POST',
      url: '/media/upload-audio/stream',
      headers: { authorization: `Bearer ${auth.token}` },
      payload: {
        filename: 'voice.m4a',
        contentBase64: Buffer.from('fake-audio-content', 'utf8').toString('base64'),
        childId: 'child-audio-stream',
      },
    });

    assert.equal(res.statusCode, 200);
    const events = parseNdjson(res.payload);
    assert.equal(events[0]?.event, 'transcript');
    assert.equal(events[0]?.data?.transcript, '一只会唱歌的鲸鱼');
    assert.ok(events.some((item) => item.event === 'story'));

    const done = events.at(-1);
    assert.equal(done?.event, 'done');
    assert.equal(done?.data?.storyStatus, 'generated');
    const contextId = done?.data?.contextId as string;
    assert.equal(await prisma.generatedItem.count({ where: { contextId } }), 1);
    assert.equal(await prisma.message.count({ where: { contextId, type: 'audio' } }), 1);

    await fastify.close();
  });
});

test('风格三态：传入则持久化、缺省则沿用、null 恢复自动', async () => {
  const { fastify, auth } = await createApp();
  const session = await prisma.creativeSession.create({ data: { userId: auth.user.id, childId: 'child-style' } });
  const send = (payload: Record<string, unknown>) => fastify.inject({
    method: 'POST',
    url: `/contexts/${session.id}/messages`,
    headers: { authorization: `Bearer ${auth.token}` },
    payload,
  });
  const storedStyle = async () => {
    const stored = await prisma.creativeSession.findUnique({ where: { id: session.id } });
    return (stored?.configJson as { style?: string } | null)?.style;
  };

  const first = await send({ text: '为什么天空是蓝色的？', style: '科普' });
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().config.style, '科普');

  // 缺省 style 字段（Web 端的行为）不应清掉已保存的风格
  const second = await send({ text: '那晚上为什么是黑的？' });
  assert.equal(second.json().config.style, '科普');
  assert.equal(await storedStyle(), '科普');

  // 移动端选择"默认"时发送 null，应恢复自动
  const third = await send({ text: '月亮会不会掉下来？', style: null });
  assert.equal(third.json().config.style, undefined);
  assert.equal(await storedStyle(), undefined);

  await fastify.close();
});

test('/style 指令设置的风格在下一条普通消息后依然保留', async () => {
  const { fastify, auth } = await createApp();
  const session = await prisma.creativeSession.create({ data: { userId: auth.user.id, childId: 'child-slash-style' } });
  const send = (text: string) => fastify.inject({
    method: 'POST',
    url: `/contexts/${session.id}/messages`,
    headers: { authorization: `Bearer ${auth.token}` },
    payload: { text },
  });

  const command = await send('/style 温柔奇幻');
  assert.equal(command.json().commandApplied, true);
  assert.equal(command.json().config.style, '温柔奇幻');

  const next = await send('小熊去找星星');
  assert.equal(next.statusCode, 200);
  assert.equal(next.json().config.style, '温柔奇幻');

  await fastify.close();
});

test('请求级 AI 上游设置优先于账号级设置', async () => {
  const models: string[] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      models.push((JSON.parse(raw) as { model: string }).model);
      const story = {
        title: '上游测试',
        sparkSummary: '摘要',
        seedCard: { genre: '奇幻', protagonist: '孩子', conflict: '秘密', nextStep: '继续' },
        microStory: '一句正文。',
        parentQuestions: ['问题一？', '问题二？', '问题三？'],
        universeHints: { likelyAssetType: 'story', possibleTags: ['测试'] },
      };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(story) } }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  const keys = ['OPENAI_BASE_URL', 'OPENAI_API_KEY', 'OPENAI_MODEL'] as const;
  const previous = keys.map((key) => process.env[key]);
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_MODEL = 'env-model';

  try {
    const { fastify, auth } = await createApp();
    await prisma.user.update({ where: { id: auth.user.id }, data: { aiUpstreamJson: { provider: 'openai', model: 'account-model' } } });
    const session = await prisma.creativeSession.create({ data: { userId: auth.user.id, childId: 'child-upstream' } });
    const send = (payload: Record<string, unknown>) => fastify.inject({
      method: 'POST',
      url: `/contexts/${session.id}/messages`,
      headers: { authorization: `Bearer ${auth.token}` },
      payload,
    });

    assert.equal((await send({ text: '第一句' })).statusCode, 200);
    assert.equal((await send({ text: '第二句', aiUpstream: { provider: 'openai', model: 'request-model' } })).statusCode, 200);
    assert.deepEqual(models, ['account-model', 'request-model']);

    await fastify.close();
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
