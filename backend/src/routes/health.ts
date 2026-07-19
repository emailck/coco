import { FastifyPluginAsync } from 'fastify';
import { evaluateReadiness, type ReadinessResult } from '../services/readiness';

type HealthRouteOptions = {
  readinessCheck?: () => Promise<ReadinessResult>;
};

const healthRoute: FastifyPluginAsync<HealthRouteOptions> = async (fastify, options) => {
  fastify.get('/health', async () => {
    return { ok: true };
  });

  fastify.get('/ready', async (_request, reply) => {
    const result = await (options.readinessCheck || evaluateReadiness)();
    if (!result.ok) {
      fastify.log.warn({ failedChecks: result.failed }, 'readiness check failed');
      return reply.status(503).send({ ok: false });
    }
    return { ok: true };
  });
};

export default healthRoute;
