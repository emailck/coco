import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { buildStoryOutputFromStoredItem, reviseStoryDetailed } from '../../services/story-generator';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig, withRuntimeAiUpstream } from '../../services/session-config';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';

function pickStyle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const contextReviseRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/revise', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { instruction?: string; style?: string; aiUpstream?: unknown };
    const instruction = body?.instruction?.trim();
    const incomingStyle = pickStyle(body?.style);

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
    const effectiveConfig = mergeSessionStoryConfig(currentConfig, { style: incomingStyle });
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

    const userSettings = await prisma.user.findUnique({
      where: { id: userId },
      select: { aiUpstreamJson: true },
    });
    const revision = await reviseStoryDetailed(
      currentStory,
      instruction,
      withRuntimeAiUpstream(
        userSettings?.aiUpstreamJson ? { ...effectiveConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : effectiveConfig,
        body?.aiUpstream,
      ),
    );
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
        configJson: effectiveConfig,
      },
    });

    return {
      messageId: message.id,
      generatedId: generated.id,
      title: story.title,
      storyProvider: revision.provider,
      revisionApplied: true,
      config: effectiveConfig,
    };
  });
};

export default contextReviseRoute;
