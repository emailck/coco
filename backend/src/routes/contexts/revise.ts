import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { buildStoryOutputFromStoredItem, reviseStoryDetailed } from '../../services/story-generator';
import { normalizeSessionStoryConfig } from '../../services/session-config';

const contextReviseRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/revise', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { instruction?: string };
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

    const currentConfig = normalizeSessionStoryConfig(session.configJson);
    const currentStory = buildStoryOutputFromStoredItem(latestGenerated);
    const message = await prisma.message.create({
      data: {
        contextId: id,
        role: 'system',
        type: 'text',
        rawText: instruction,
        transcript: instruction,
      },
    });

    const revision = await reviseStoryDetailed(currentStory, instruction, currentConfig);
    const story = revision.story;

    const generated = await prisma.generatedItem.create({
      data: {
        contextId: id,
        sourceMessageId: message.id,
        title: story.title,
        sparkSummary: story.sparkSummary,
        seedCardJson: story.seedCard,
        microStory: story.microStory,
        parentQuestionsJson: story.parentQuestions,
        universeHintsJson: story.universeHints,
      },
    });

    await prisma.creativeSession.update({
      where: { id },
      data: {
        title: story.title,
        summary: story.sparkSummary,
      },
    });

    return {
      messageId: message.id,
      generatedId: generated.id,
      title: story.title,
      storyProvider: revision.provider,
      revisionApplied: true,
      config: currentConfig,
    };
  });
};

export default contextReviseRoute;
