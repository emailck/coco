import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
import { normalizeSessionStoryConfig, mergeSessionStoryConfig, withRuntimeAiUpstream } from '../../services/session-config';
import { tryParseSlashCommand } from '../../services/slash-commands';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';
import { normalizeStoredStoryPreference } from '../../services/story-preference-settings';
import { buildSessionContextTurns } from '../../services/session-context';

function pickStyle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function pickPhotoMessageIds(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim()).slice(-3)
    : [];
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

      const body = request.body as { childId?: string; text?: string; style?: string; photoMessageIds?: string[]; aiUpstream?: unknown };
      const childId = body?.childId?.trim() || 'default-child';
      const text = body?.text?.trim();
      const style = pickStyle(body?.style);
      const userSettings = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiUpstreamJson: true, storyPreferenceJson: true },
      });
      const storyPreference = normalizeStoredStoryPreference(userSettings?.storyPreferenceJson);
      const photoMessageIds = pickPhotoMessageIds(body?.photoMessageIds);

      if (!text) {
        return reply.status(400).send({ error: 'text is required' });
      }

      const initialConfig = mergeSessionStoryConfig(normalizeSessionStoryConfig(null), { ...storyPreference, style: style || storyPreference.style });
      const runtimeConfig = withRuntimeAiUpstream(initialConfig, body?.aiUpstream);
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

      const referenceMessages = photoMessageIds.length
        ? await prisma.message.findMany({
            where: {
              id: { in: photoMessageIds },
              type: 'image',
              context: { userId },
            },
          })
        : [];
      const generationConfig = {
        ...runtimeConfig,
        referenceImages: referenceMessages
          .filter((item) => item.mediaUrl)
          .map((item) => ({ path: item.mediaUrl as string, mimeType: item.rawText || undefined })),
        contextTurns: buildSessionContextTurns(referenceMessages, []),
      };
      const generation = await generateStoryFromIdeaDetailed(
        text,
        withRuntimeAiUpstream(
          userSettings?.aiUpstreamJson ? { ...generationConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : generationConfig,
          body?.aiUpstream,
        ),
      );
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
            include: {
              likes: {
                where: { userId },
                select: { id: true },
              },
            },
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
        generatedItems: session.generatedItems.map((item) => {
          const { likes, ...generatedItem } = item;
          return { ...generatedItem, likedByMe: likes.length > 0 };
        }),
      };
    } catch (error) {
      fastify.log.error(error, 'GET /contexts/:id failed');
      return reply.status(500).send({ error: 'context_detail_failed' });
    }
  });
};

export default contextsRoute;
