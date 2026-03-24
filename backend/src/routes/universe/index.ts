import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { normalizeUniverseAssetType } from './types';

const universeRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/add-to-universe', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const { id } = request.params as { id: string };

      const session = await prisma.creativeSession.findFirst({
        where: { id, userId },
        include: {
          generatedItems: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!session) {
        return reply.status(404).send({ error: 'context not found' });
      }

      const latest = session.generatedItems[0];
      if (!latest) {
        return reply.status(400).send({ error: 'no generated item found' });
      }

      const hints = latest.universeHintsJson as { likelyAssetType?: string; possibleTags?: string[] } | null;
      const assetType = normalizeUniverseAssetType(hints?.likelyAssetType);

      const asset = await prisma.universeAsset.create({
        data: {
          userId,
          childId: session.childId,
          contextId: session.id,
          type: assetType,
          title: latest.title || session.title || '未命名宇宙资产',
          summary: latest.sparkSummary || session.summary,
          metadataJson: {
            tags: hints?.possibleTags || [],
            sourceGeneratedItemId: latest.id,
            sourceContextId: session.id,
          },
        },
      });

      return { assetId: asset.id, title: asset.title, type: asset.type };
    } catch (error) {
      fastify.log.error(error, 'POST /contexts/:id/add-to-universe failed');
      return reply.status(500).send({ error: 'add_to_universe_failed' });
    }
  });

  fastify.get('/universe/:childId', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const { childId } = request.params as { childId: string };
      const assets = await prisma.universeAsset.findMany({
        where: { userId, childId },
        orderBy: { createdAt: 'desc' },
      });

      return {
        assets,
        grouped: {
          character: assets.filter((a) => a.type === 'character'),
          creature: assets.filter((a) => a.type === 'creature'),
          place: assets.filter((a) => a.type === 'place'),
          rule: assets.filter((a) => a.type === 'rule'),
          story: assets.filter((a) => a.type === 'story'),
        },
      };
    } catch (error) {
      fastify.log.error(error, 'GET /universe/:childId failed');
      return reply.status(500).send({ error: 'universe_list_failed' });
    }
  });
};

export default universeRoute;
