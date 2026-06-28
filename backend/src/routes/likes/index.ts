import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

const likesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/likes', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const likes = await prisma.generatedItemLike.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          generatedItem: {
            include: {
              context: {
                select: {
                  id: true,
                  childId: true,
                  title: true,
                },
              },
            },
          },
        },
      });

      return {
        likes: likes.map((like) => ({
          id: like.id,
          generatedItemId: like.generatedItemId,
          contextId: like.generatedItem.contextId,
          title: like.generatedItem.title,
          summary: like.generatedItem.sparkSummary,
          microStory: like.generatedItem.microStory,
          parentQuestions: asStringArray(like.generatedItem.parentQuestionsJson),
          createdAt: like.generatedItem.createdAt,
          likedAt: like.createdAt,
          contextTitle: like.generatedItem.context.title,
          childId: like.generatedItem.context.childId,
        })),
      };
    } catch (error) {
      fastify.log.error(error, 'GET /likes failed');
      return reply.status(500).send({ error: 'likes_failed' });
    }
  });

  fastify.post('/generated-items/:id/like', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const params = request.params as { id: string };
      const body = request.body as { liked?: boolean } | null;
      const generatedItemId = params.id;
      const shouldLike = body?.liked !== false;

      const generatedItem = await prisma.generatedItem.findFirst({
        where: {
          id: generatedItemId,
          context: { userId },
        },
        select: { id: true },
      });

      if (!generatedItem) {
        return reply.status(404).send({ error: 'generated_item_not_found' });
      }

      if (shouldLike) {
        await prisma.generatedItemLike.upsert({
          where: { userId_generatedItemId: { userId, generatedItemId } },
          update: {},
          create: { userId, generatedItemId },
        });
      } else {
        await prisma.generatedItemLike.deleteMany({ where: { userId, generatedItemId } });
      }

      return { generatedItemId, liked: shouldLike };
    } catch (error) {
      fastify.log.error(error, 'POST /generated-items/:id/like failed');
      return reply.status(500).send({ error: 'like_failed' });
    }
  });
};

export default likesRoute;
