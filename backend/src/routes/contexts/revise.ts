import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { pickStyle } from '../../lib/request-fields';
import { buildStoryOutputFromStoredItem, reviseStoryDetailed } from '../../services/story-generator';
import { prepareStoryTurn, saveStoryTurnResult } from '../../services/story-turn';

const contextReviseRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/revise', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { instruction?: string; style?: string; aiUpstream?: unknown };
    const instruction = body?.instruction?.trim();

    if (!instruction) {
      return reply.status(400).send({ error: 'instruction_required' });
    }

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
      return reply.status(404).send({ error: 'context_not_found' });
    }

    const latestGenerated = session.generatedItems[0];
    if (!latestGenerated) {
      return reply.status(400).send({ error: 'no_generated_item_to_adjust' });
    }

    const turn = await prepareStoryTurn({
      userId,
      contextId: id,
      storedConfig: session.configJson,
      incomingStyle: pickStyle(body?.style),
      requestAiUpstream: body?.aiUpstream,
    });
    const message = await prisma.message.create({
      data: {
        contextId: id,
        role: 'system',
        type: 'text',
        rawText: instruction,
        transcript: instruction,
      },
    });

    // 改写只基于上一版故事，不带会话历史
    const revision = await reviseStoryDetailed(
      buildStoryOutputFromStoredItem(latestGenerated),
      instruction,
      turn.withAiUpstream(turn.effectiveConfig),
    );
    const generated = await saveStoryTurnResult(turn, message.id, revision.story);

    return {
      messageId: message.id,
      generatedId: generated.id,
      title: revision.story.title,
      storyProvider: revision.provider,
      revisionApplied: true,
      config: turn.effectiveConfig,
    };
  });
};

export default contextReviseRoute;
