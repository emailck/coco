import * as assert from 'node:assert';
import { test } from 'node:test';
import Fastify from 'fastify';
import appPlugin from '../../src/app';

function restoreEnvironment(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test('untrusted X-Forwarded-For values cannot bypass the rate limit', async (t) => {
  const previousMax = process.env.RATE_LIMIT_MAX;
  const previousWindowMs = process.env.RATE_LIMIT_WINDOW_MS;
  process.env.RATE_LIMIT_MAX = '2';
  process.env.RATE_LIMIT_WINDOW_MS = '60000';
  t.after(() => {
    restoreEnvironment('RATE_LIMIT_MAX', previousMax);
    restoreEnvironment('RATE_LIMIT_WINDOW_MS', previousWindowMs);
  });

  const app = Fastify({ trustProxy: false });
  await app.register(appPlugin);
  t.after(() => void app.close());

  const first = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.1' } });
  const second = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.2' } });
  const rejected = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.3' } });

  assert.strictEqual(first.statusCode, 200);
  assert.strictEqual(second.statusCode, 200);
  assert.strictEqual(rejected.statusCode, 429);
  assert.deepStrictEqual(rejected.json(), { error: 'too_many_requests' });
  assert.match(rejected.headers['retry-after'] || '', /^\d+$/);
  assert.strictEqual(rejected.headers['x-content-type-options'], 'nosniff');
  assert.strictEqual(rejected.headers['cache-control'], 'no-store');
});

test('trusted proxy client IPs receive separate rate-limit buckets', async (t) => {
  const previousMax = process.env.RATE_LIMIT_MAX;
  const previousWindowMs = process.env.RATE_LIMIT_WINDOW_MS;
  process.env.RATE_LIMIT_MAX = '1';
  process.env.RATE_LIMIT_WINDOW_MS = '60000';
  t.after(() => {
    restoreEnvironment('RATE_LIMIT_MAX', previousMax);
    restoreEnvironment('RATE_LIMIT_WINDOW_MS', previousWindowMs);
  });

  const app = Fastify({ trustProxy: true });
  await app.register(appPlugin);
  t.after(() => void app.close());

  const clientA = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.10' } });
  const clientB = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.11' } });
  const clientAAgain = await app.inject({ url: '/', headers: { 'x-forwarded-for': '198.51.100.10' } });

  assert.strictEqual(clientA.statusCode, 200);
  assert.strictEqual(clientB.statusCode, 200);
  assert.strictEqual(clientAAgain.statusCode, 429);
  assert.deepStrictEqual(clientAAgain.json(), { error: 'too_many_requests' });
});

test('rate-limit buckets are isolated between app instances', async (t) => {
  const previousMax = process.env.RATE_LIMIT_MAX;
  const previousWindowMs = process.env.RATE_LIMIT_WINDOW_MS;
  process.env.RATE_LIMIT_MAX = '1';
  process.env.RATE_LIMIT_WINDOW_MS = '60000';
  t.after(() => {
    restoreEnvironment('RATE_LIMIT_MAX', previousMax);
    restoreEnvironment('RATE_LIMIT_WINDOW_MS', previousWindowMs);
  });

  const firstApp = Fastify();
  const secondApp = Fastify();
  await firstApp.register(appPlugin);
  await secondApp.register(appPlugin);
  t.after(() => void Promise.all([firstApp.close(), secondApp.close()]));

  assert.strictEqual((await firstApp.inject({ url: '/' })).statusCode, 200);
  assert.strictEqual((await firstApp.inject({ url: '/' })).statusCode, 429);
  assert.strictEqual((await secondApp.inject({ url: '/' })).statusCode, 200);
});
