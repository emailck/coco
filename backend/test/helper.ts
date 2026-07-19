import Fastify from 'fastify';
import * as test from 'node:test';
import appPlugin from '../src/app';

export type TestContext = {
  after: typeof test.after;
};

export async function build(t: TestContext) {
  const app = Fastify();
  await app.register(appPlugin);
  t.after(() => void app.close());
  return app;
}
