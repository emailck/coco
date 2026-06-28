import { FastifyPluginAsync } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db';
import { normalizeStoredStoryPreference } from '../../services/story-preference-settings';

const storyPreferenceSettingsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/settings/story-preference', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) return reply.status(401).send({ error: 'unauthorized' });

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { storyPreferenceJson: true },
    });

    return { storyPreference: normalizeStoredStoryPreference(user?.storyPreferenceJson) };
  });

  fastify.put('/settings/story-preference', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) return reply.status(401).send({ error: 'unauthorized' });

    const body = request.body as { storyPreference?: unknown } | undefined;
    const storyPreference = normalizeStoredStoryPreference(body?.storyPreference);
    const shouldClear = !storyPreference.style && !storyPreference.length && !storyPreference.systemPrompt;

    await prisma.user.update({
      where: { id: userId },
      data: { storyPreferenceJson: shouldClear ? Prisma.JsonNull : storyPreference },
    });

    return { storyPreference };
  });
};

export default storyPreferenceSettingsRoute;
