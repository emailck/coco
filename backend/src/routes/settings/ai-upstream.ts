import { FastifyPluginAsync } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db';
import { normalizeStoredAiUpstreamPreference } from '../../services/ai-upstream-settings';

const aiUpstreamSettingsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/settings/ai-upstream', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { aiUpstreamJson: true },
    });

    return {
      aiUpstream: normalizeStoredAiUpstreamPreference(user?.aiUpstreamJson),
    };
  });

  fastify.put('/settings/ai-upstream', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const body = request.body as { aiUpstream?: unknown } | undefined;
    const aiUpstream = normalizeStoredAiUpstreamPreference(body?.aiUpstream);

    await prisma.user.update({
      where: { id: userId },
      data: {
        aiUpstreamJson: aiUpstream.provider === 'default' ? Prisma.JsonNull : aiUpstream,
      },
    });

    return { aiUpstream };
  });
};

export default aiUpstreamSettingsRoute;
