import { FastifyPluginAsync, FastifyServerOptions } from 'fastify';
import { randomUUID } from 'node:crypto';
import root from './routes/root';
import health from './routes/health';
import contextsRoute from './routes/contexts/index';
import contextMessagesRoute from './routes/contexts/messages';
import contextStreamMessagesRoute from './routes/contexts/stream-messages';
import contextReviseRoute from './routes/contexts/revise';
import universeRoute from './routes/universe/index';
import mediaRoute from './routes/media/index';
import authPlugin from './plugins/auth';
import authRoute from './routes/auth/index';
import adminInviteCodesRoute from './routes/admin/invite-codes';
import aiUpstreamSettingsRoute from './routes/settings/ai-upstream';
import storyPreferenceSettingsRoute from './routes/settings/story-preference';
import parentInsightsRoute from './routes/parent/insights';
import likesRoute from './routes/likes/index';

export interface AppOptions extends FastifyServerOptions {}

const options: AppOptions = {};

const PRODUCTION = process.env.NODE_ENV === 'production';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const DEFAULT_RATE_LIMIT_MAX = 120;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

function requireStrongProductionSecret(name: string) {
  const value = process.env[name]?.trim();
  if (!PRODUCTION) return;
  if (!value || value === 'replace-me' || value === 'dev-admin-key' || value.length < 32) {
    throw new Error(`${name}_must_be_set_to_a_strong_value_in_production`);
  }
}

function getRequestIp(request: import('fastify').FastifyRequest) {
  const forwardedFor = request.headers['x-forwarded-for'];
  const firstForwarded = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
  return firstForwarded?.split(',')[0]?.trim() || request.ip || 'unknown';
}

const app: FastifyPluginAsync<AppOptions> = async (fastify): Promise<void> => {
  requireStrongProductionSecret('ADMIN_API_KEY');

  fastify.addHook('onRequest', async (request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    reply.header('cache-control', 'no-store');

    const max = Number(process.env.RATE_LIMIT_MAX || DEFAULT_RATE_LIMIT_MAX);
    const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || DEFAULT_RATE_LIMIT_WINDOW_MS);
    const now = Date.now();
    const key = `${getRequestIp(request)}:${request.method}:${request.routeOptions.url || request.url.split('?')[0]}`;
    const bucket = rateLimitBuckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    } else if (bucket.count >= max) {
      reply.header('retry-after', String(Math.ceil((bucket.resetAt - now) / 1000)));
      await reply.status(429).send({ error: 'too_many_requests' });
      return;
    } else {
      bucket.count += 1;
    }
  });

  fastify.addHook('preHandler', async (request, reply) => {
    if (SAFE_METHODS.has(request.method)) return;
    const origin = request.headers.origin;
    if (!origin) return;

    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const forwardedProto = Array.isArray(request.headers['x-forwarded-proto'])
      ? request.headers['x-forwarded-proto'][0]
      : request.headers['x-forwarded-proto'];
    const proto = forwardedProto || request.protocol;
    const sameOrigin = origin === `${proto}://${request.headers.host}`;

    if (!sameOrigin && !allowedOrigins.includes(origin)) {
      await reply.status(403).send({ error: 'origin_forbidden' });
    }
  });

  fastify.addHook('onResponse', async () => {
    if (rateLimitBuckets.size > 10_000 && Math.random() < 0.01) {
      const now = Date.now();
      for (const [key, bucket] of rateLimitBuckets) {
        if (bucket.resetAt <= now) rateLimitBuckets.delete(key);
      }
    }
  });

  fastify.setErrorHandler((error, request, reply) => {
    const requestId = request.id || randomUUID();
    request.log.error({ err: error, requestId }, 'request failed');
    const statusCode = typeof error === 'object' && error && 'statusCode' in error && typeof error.statusCode === 'number' && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    reply.status(statusCode).send({ error: statusCode >= 500 ? 'internal_error' : 'bad_request', requestId });
  });
  await fastify.register(authPlugin);
  await fastify.register(root);
  await fastify.register(health);
  await fastify.register(authRoute);
  await fastify.register(adminInviteCodesRoute);
  await fastify.register(aiUpstreamSettingsRoute);
  await fastify.register(storyPreferenceSettingsRoute);
  await fastify.register(contextsRoute);
  await fastify.register(contextMessagesRoute);
  await fastify.register(contextStreamMessagesRoute);
  await fastify.register(contextReviseRoute);
  await fastify.register(universeRoute);
  await fastify.register(parentInsightsRoute);
  await fastify.register(likesRoute);
  await fastify.register(mediaRoute);
};

export default app;
export { app, options };
