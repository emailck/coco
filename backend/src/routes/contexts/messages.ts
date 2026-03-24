import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig } from '../../services/session-config';
import { tryParseSlashCommand } from '../../services/slash-commands';

const contextMessagesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/messages', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { role?: 'child' | 'parent' | 'system'; type?: 'text' | 'audio' | 'image'; text?: string };

    const text = body?.text?.trim();
    const role = body?.role || 'child';
    const type = body?.type || 'text';

    if (!text) {
      return reply.status(400).send({ error: 'text is required' });
    }

    const session = await prisma.creativeSession.findFirst({ where: { id, userId } });
    if (!session) {
      return reply.status(404).send({ error: 'context not found' });
    }

    const currentConfig = normalizeSessionStoryConfig(session.configJson);
    const command = tryParseSlashCommand(text, currentConfig);
    if (command) {
      const nextConfig =
        command.type === 'update'
          ? mergeSessionStoryConfig(currentConfig, command.configPatch)
          : currentConfig;

      const message = await prisma.message.create({
        data: {
          contextId: id,
          role: 'system',
          type: 'text',
          rawText: text,
          transcript: command.systemMessage,
        },
      });

      await prisma.creativeSession.update({
        where: { id },
        data: {
          configJson: nextConfig,
          summary: '已更新生成设置，等待下一条灵感。',
        },
      });

      return {
        messageId: message.id,
        generatedId: null,
        title: session.title || '新的创作线',
        storyProvider: null,
        commandApplied: true,
        commandMessage: command.systemMessage,
        config: nextConfig,
      };
    }

    const message = await prisma.message.create({
      data: {
        contextId: id,
        role,
        type,
        rawText: text,
        transcript: text,
      },
    });

    const generation = await generateStoryFromIdeaDetailed(text, currentConfig);
    const story = generation.story;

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
      storyProvider: generation.provider,
      commandApplied: false,
      commandMessage: null,
      config: currentConfig,
    };
  });
};

export default contextMessagesRoute;
