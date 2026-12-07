import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import app from '../../src/app';
import { prisma } from '../../src/lib/db';
import { createAuthenticatedUser } from '../auth-helper';

type FakeUpstream = {
  baseUrl: string;
  requestBodies: string[];
  /** 上游连接被调用方关闭时 resolve */
  upstreamClosed: Promise<void>;
  close: () => Promise<void>;
};

/** 启动一个假的 OpenAI 兼容上游；mode=hang 时只吐出标题后挂起，模拟长时间生成 */
async function startFakeOpenAI(mode: 'json' | 'hang'): Promise<FakeUpstream> {
  const requestBodies: string[] = [];
  let markClosed: () => void = () => {};
  const upstreamClosed = new Promise<void>((resolve) => {
    markClosed = resolve;
  });

  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      requestBodies.push(raw);
      if (mode === 'json') {
        const story = {
          title: '限量历史',
          sparkSummary: '摘要',
          seedCard: { genre: '奇幻', protagonist: '孩子', conflict: '秘密', nextStep: '继续' },
          microStory: '一句正文。',
          parentQuestions: ['问题一？', '问题二？', '问题三？'],
          universeHints: { likelyAssetType: 'story', possibleTags: ['测试'] },
        };
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(story) } }] }));
        return;
      }

      res.on('close', markClosed);
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const delta = JSON.stringify({ choices: [{ delta: { content: '{"type":"title","text":"挂起的龙"}\n' } }] });
      res.write(`data: ${delta}\n\n`);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    requestBodies,
    upstreamClosed,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function withOpenAIEnv(baseUrl: string, run: () => Promise<void>) {
  const keys = ['OPENAI_BASE_URL', 'OPENAI_API_KEY', 'OPENAI_MODEL'] as const;
  const previous = keys.map((key) => process.env[key]);
  process.env.OPENAI_BASE_URL = baseUrl;
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.OPENAI_MODEL = 'test-model';
  try {
    await run();
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`timeout: ${label}`)), ms)),
  ]);
}

test('续写只带最近 N 轮历史，且窗口外的参考照片仍可使用', async () => {
  const upstream = await startFakeOpenAI('json');
  const imageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-history-'));
  const imagePath = path.join(imageDir, 'old-photo.png');
  fs.writeFileSync(imagePath, Buffer.from('fake-png-bytes'));

  try {
    await withOpenAIEnv(upstream.baseUrl, async () => {
      const fastify = Fastify();
      await fastify.register(app);
      const auth = await createAuthenticatedUser(fastify);

      const session = await prisma.creativeSession.create({
        data: { userId: auth.user.id, childId: 'child-history-window', title: '长会话' },
      });
      const base = Date.now() - 60_000;
      // 最早的一条是照片，随后 15 条文字，照片必然落在最近 10 条窗口之外
      const photo = await prisma.message.create({
        data: { contextId: session.id, role: 'child', type: 'image', rawText: 'image/png', mediaUrl: imagePath, createdAt: new Date(base) },
      });
      for (let index = 0; index < 15; index += 1) {
        await prisma.message.create({
          data: {
            contextId: session.id,
            role: 'child',
            type: 'text',
            rawText: `历史${String(index).padStart(2, '0')}号`,
            transcript: `历史${String(index).padStart(2, '0')}号`,
            createdAt: new Date(base + (index + 1) * 1000),
          },
        });
      }

      const res = await fastify.inject({
        method: 'POST',
        url: `/contexts/${session.id}/messages`,
        headers: { authorization: `Bearer ${auth.token}` },
        payload: { text: '新的灵感', photoMessageIds: [photo.id] },
      });

      assert.equal(res.statusCode, 200);
      assert.equal(upstream.requestBodies.length, 1);
      const sent = upstream.requestBodies[0];
      assert.doesNotMatch(sent, /历史00号/, '窗口外的旧消息不应进入 prompt');
      assert.doesNotMatch(sent, /历史04号/, '窗口外的旧消息不应进入 prompt');
      assert.match(sent, /历史05号/);
      assert.match(sent, /历史14号/);
      assert.match(sent, /data:image\/png;base64,/, '窗口外的照片仍应作为参考图发送');

      await fastify.close();
    });
  } finally {
    await upstream.close();
    fs.rmSync(imageDir, { recursive: true, force: true });
  }
});

test('流式续写中客户端断开：取消上游、不兜底生成、不落库结果，但保留孩子的消息', async () => {
  const upstream = await startFakeOpenAI('hang');

  try {
    await withOpenAIEnv(upstream.baseUrl, async () => {
      const fastify = Fastify();
      await fastify.register(app);
      const auth = await createAuthenticatedUser(fastify);
      const session = await prisma.creativeSession.create({
        data: { userId: auth.user.id, childId: 'child-stream-abort', title: '断开测试' },
      });

      await fastify.listen({ port: 0, host: '127.0.0.1' });
      const address = fastify.server.address();
      assert.ok(address && typeof address === 'object');

      // 收到第一段流式内容后立即断开，模拟孩子中途退出 App
      await new Promise<void>((resolve, reject) => {
        const payload = JSON.stringify({ text: '一只会飞的龙' });
        const req = http.request({
          host: '127.0.0.1',
          port: address.port,
          method: 'POST',
          path: `/contexts/${session.id}/messages/stream`,
          headers: {
            authorization: `Bearer ${auth.token}`,
            'content-type': 'application/json',
            'content-length': Buffer.byteLength(payload),
          },
        }, (res) => {
          res.once('data', () => {
            req.destroy();
            resolve();
          });
        });
        req.on('error', (error) => {
          if ((error as NodeJS.ErrnoException).code !== 'ECONNRESET') reject(error);
        });
        req.end(payload);
      });

      await withTimeout(upstream.upstreamClosed, 5000, '上游请求应在客户端断开后被取消');
      // 留出时间让路由走完收尾逻辑，确认没有触发兜底生成或落库
      await new Promise((resolve) => setTimeout(resolve, 300));

      assert.equal(upstream.requestBodies.length, 1, '断开后不应再调用兜底/备用上游');
      assert.equal(await prisma.generatedItem.count({ where: { contextId: session.id } }), 0);
      const messages = await prisma.message.findMany({ where: { contextId: session.id } });
      assert.equal(messages.length, 1);
      assert.equal(messages[0].rawText, '一只会飞的龙');

      await fastify.close();
    });
  } finally {
    await upstream.close();
  }
});
