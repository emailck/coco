import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import Fastify, { type FastifyInstance } from 'fastify';
import app from '../../src/app';
import { prisma } from '../../src/lib/db';
import { createAuthenticatedUser } from '../auth-helper';

async function createUserWithChildInputs(fastify: FastifyInstance, childId: string, inputs: string[]) {
  const auth = await createAuthenticatedUser(fastify);
  await prisma.creativeSession.create({
    data: {
      userId: auth.user.id,
      childId,
      title: '测试创作线',
      messages: {
        create: inputs.map((text) => ({ role: 'child' as const, type: 'text' as const, rawText: text, transcript: text })),
      },
    },
  });
  return auth;
}

async function getInsights(fastify: FastifyInstance, token: string, analyze: boolean) {
  const res = await fastify.inject({
    method: 'GET',
    url: analyze ? '/parent/insights?analyze=1' : '/parent/insights',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200);
  return res.json();
}

test('怪物、害怕、打斗等创作常见内容不产生任何关注信号', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createUserWithChildInputs(fastify, 'child-creative', [
    '有一个超大的怪物，我好害怕，晚上做了噩梦',
    '我们一起打败了坏蛋，城堡爆炸了',
    '如果星星消失了会怎么样？小熊很孤单',
  ]);

  const body = await getInsights(fastify, auth.token, true);
  assert.equal(body.analysis.provider, 'heuristic');
  assert.equal(body.analysis.insight.concernLevel, 'none');
  assert.deepEqual(body.analysis.insight.attentionSignals, []);
  assert.equal('possibleConcerns' in body.analysis.insight, false);

  await fastify.close();
});

test('出现自伤类表达时提醒家长重点关注', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const auth = await createUserWithChildInputs(fastify, 'child-self-harm', ['我不想活了']);

  const body = await getInsights(fastify, auth.token, true);
  assert.equal(body.analysis.insight.concernLevel, 'attention');
  assert.equal(body.analysis.insight.attentionSignals.length, 1);

  await fastify.close();
});

test('模型返回 none 时不能把关键词判定的 attention 降级', async () => {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const insight = {
        interests: ['龙'],
        strengths: ['想象力'],
        questions: [],
        attentionSignals: [],
        concernLevel: 'none',
        conversationStarters: ['今天的龙去了哪里？'],
        summary: '模型总结',
      };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(insight) } }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  const keys = ['OPENAI_BASE_URL', 'OPENAI_API_KEY'] as const;
  const previous = keys.map((key) => process.env[key]);
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.OPENAI_API_KEY = 'test-key';

  try {
    const fastify = Fastify();
    await fastify.register(app);
    const auth = await createUserWithChildInputs(fastify, 'child-llm-downgrade', ['龙飞走了，我想死']);

    const body = await getInsights(fastify, auth.token, true);
    assert.equal(body.analysis.provider, 'openai');
    assert.equal(body.analysis.insight.summary, '模型总结');
    assert.equal(body.analysis.insight.concernLevel, 'attention');
    assert.ok(body.analysis.insight.attentionSignals.length >= 1);

    await fastify.close();
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('旧报告中的 watch 等级与信号读取时按 none 处理', async () => {
  const fastify = Fastify();
  await fastify.register(app);
  const childId = 'child-legacy-report';
  const auth = await createUserWithChildInputs(fastify, childId, ['我画了一只会喷火的怪物']);
  await prisma.parentInsightReport.create({
    data: {
      userId: auth.user.id,
      childId,
      provider: 'openai',
      insightJson: {
        interests: ['怪物'],
        strengths: ['想象力'],
        questions: [],
        attentionSignals: ['出现过怪物相关表达'],
        concernLevel: 'watch',
        possibleConcerns: ['旧字段'],
        conversationStarters: ['怪物喜欢吃什么？'],
        summary: '旧报告',
      },
      statsJson: {},
    },
  });

  const body = await getInsights(fastify, auth.token, false);
  assert.equal(body.analysis.insight.summary, '旧报告');
  assert.equal(body.analysis.insight.concernLevel, 'none');
  assert.deepEqual(body.analysis.insight.attentionSignals, []);
  assert.equal('possibleConcerns' in body.analysis.insight, false);

  await fastify.close();
});
