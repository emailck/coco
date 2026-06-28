import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig, withRuntimeAiUpstream } from '../../services/session-config';
import { tryParseSlashCommand } from '../../services/slash-commands';
import { buildSessionContextTurns } from '../../services/session-context';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';

function pickStyle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function pickPhotoMessageIds(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim()).slice(-3)
    : [];
}

const contextMessagesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/messages', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { role?: 'child' | 'parent' | 'system'; type?: 'text' | 'audio' | 'image'; text?: string; style?: string; photoMessageIds?: string[]; aiUpstream?: unknown };

    const text = body?.text?.trim();
    const role = body?.role || 'child';
    const type = body?.type || 'text';
    const incomingStyle = pickStyle(body?.style);
    const photoMessageIds = pickPhotoMessageIds(body?.photoMessageIds);

    if (!text) {
      return reply.status(400).send({ error: 'text is required' });
    }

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
      return reply.status(404).send({ error: 'context not found' });
    }

    const currentConfig = normalizeSessionStoryConfig(session.configJson);
    const effectiveConfig = mergeSessionStoryConfig(currentConfig, { style: incomingStyle });
    const command = tryParseSlashCommand(text, currentConfig);
    if (command) {
      const nextConfig =
        command.type === 'update'
          ? mergeSessionStoryConfig(effectiveConfig, command.configPatch)
          : effectiveConfig;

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

    if (incomingStyle && incomingStyle !== currentConfig.style) {
      await prisma.creativeSession.update({
        where: { id },
        data: {
          configJson: effectiveConfig,
        },
      });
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

    const userSettings = await prisma.user.findUnique({
      where: { id: userId },
      select: { aiUpstreamJson: true },
    });
    const baseGenerationConfig = mergeSessionStoryConfig(effectiveConfig, {
      contextTurns: buildSessionContextTurns(session.messages, session.generatedItems),
      referenceImages: session.messages
        .filter((item) => photoMessageIds.includes(item.id) && item.type === 'image' && item.mediaUrl)
        .map((item) => ({ path: item.mediaUrl as string, mimeType: item.rawText || undefined })),
    });
    const generationConfig = withRuntimeAiUpstream(
      userSettings?.aiUpstreamJson ? { ...baseGenerationConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : baseGenerationConfig,
      body?.aiUpstream,
    );
    const generation = await generateStoryFromIdeaDetailed(text, generationConfig);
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
        configJson: effectiveConfig,
      },
    });

    return {
      messageId: message.id,
      generatedId: generated.id,
      title: story.title,
      storyProvider: generation.provider,
      commandApplied: false,
      commandMessage: null,
      config: effectiveConfig,
    };
  });
};

export default contextMessagesRoute;
