import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
import { normalizeSessionStoryConfig, mergeSessionStoryConfig } from '../../services/session-config';
import { tryParseSlashCommand } from '../../services/slash-commands';

function pickStyle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const contextsRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/contexts', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const contexts = await prisma.creativeSession.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          childId: true,
          title: true,
          summary: true,
          status: true,
          updatedAt: true,
        },
      });

      return { contexts };
    } catch (error) {
      fastify.log.error(error, 'GET /contexts failed');
      return reply.status(500).send({ error: 'contexts_failed' });
    }
  });

  fastify.post('/contexts', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const body = request.body as { childId?: string; text?: string; style?: string };
      const childId = body?.childId?.trim() || 'default-child';
      const text = body?.text?.trim();
      const style = pickStyle(body?.style);

      if (!text) {
        return reply.status(400).send({ error: 'text is required' });
      }

      const initialConfig = mergeSessionStoryConfig(normalizeSessionStoryConfig(null), { style });
      const command = tryParseSlashCommand(text, initialConfig);
      if (command) {
        const context = await prisma.creativeSession.create({
          data: {
            userId,
            childId,
            title: '新的创作线',
            summary: '已更新生成设置，等待下一条灵感。',
            configJson: command.type === 'update' ? mergeSessionStoryConfig(initialConfig, command.configPatch) : initialConfig,
            messages: {
              create: {
                role: 'system',
                type: 'text',
                rawText: text,
                transcript: command.systemMessage,
              },
            },
          },
        });

        return {
          contextId: context.id,
          title: context.title,
          generatedId: null,
          storyProvider: null,
          commandApplied: true,
          commandMessage: command.systemMessage,
          config: context.configJson,
        };
      }

      const generation = await generateStoryFromIdeaDetailed(text, initialConfig);
      const story = generation.story;

      const context = await prisma.creativeSession.create({
        data: {
          userId,
          childId,
          title: story.title,
          summary: story.sparkSummary,
          configJson: initialConfig,
          messages: {
            create: {
              role: 'child',
              type: 'text',
              rawText: text,
              transcript: text,
            },
          },
        },
        include: {
          messages: true,
        },
      });

      const sourceMessage = context.messages[0];

      const generated = await prisma.generatedItem.create({
        data: {
          contextId: context.id,
          sourceMessageId: sourceMessage?.id,
          title: story.title,
          sparkSummary: story.sparkSummary,
          seedCardJson: story.seedCard,
          microStory: story.microStory,
          parentQuestionsJson: story.parentQuestions,
          universeHintsJson: story.universeHints,
        },
      });

      return {
        contextId: context.id,
        title: story.title,
        generatedId: generated.id,
        storyProvider: generation.provider,
        commandApplied: false,
        commandMessage: null,
        config: initialConfig,
      };
    } catch (error) {
      fastify.log.error(error, 'POST /contexts failed');
      return reply.status(500).send({ error: 'create_context_failed' });
    }
  });

  fastify.get('/contexts/:id', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const params = request.params as { id: string };
      const id = params.id;

      const session = await prisma.creativeSession.findFirst({
        where: { id, userId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          generatedItems: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!session) {
        return reply.status(404).send({ error: 'not found' });
      }

      return {
        session: {
          id: session.id,
          childId: session.childId,
          title: session.title,
          summary: session.summary,
          configJson: session.configJson,
          status: session.status,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
        },
        messages: session.messages,
        generatedItems: session.generatedItems,
      };
    } catch (error) {
      fastify.log.error(error, 'GET /contexts/:id failed');
      return reply.status(500).send({ error: 'context_detail_failed' });
    }
  });
};

export default contextsRoute;
