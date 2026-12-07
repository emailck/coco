import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { pickPhotoMessageIds, pickStyle } from '../../lib/request-fields';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
import { mergeSessionStoryConfig } from '../../services/session-config';
import { tryParseSlashCommand } from '../../services/slash-commands';
import { buildContinuationConfig, prepareStoryTurn, resolveStoryConfig, saveStoryTurnResult } from '../../services/story-turn';

const contextMessagesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/messages', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { role?: 'child' | 'parent' | 'system'; type?: 'text' | 'audio' | 'image'; text?: string; style?: string; photoMessageIds?: string[]; aiUpstream?: unknown };
    const text = body?.text?.trim();
    const incomingStyle = pickStyle(body?.style);

    if (!text) {
      return reply.status(400).send({ error: 'text is required' });
    }

    const session = await prisma.creativeSession.findFirst({
      where: { id, userId },
      select: { title: true, configJson: true },
    });
    if (!session) {
      return reply.status(404).send({ error: 'context not found' });
    }

    // 斜杠指令只更新会话设置，不触发生成
    const { currentConfig, effectiveConfig } = resolveStoryConfig(session.configJson, incomingStyle);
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

    const turn = await prepareStoryTurn({
      userId,
      contextId: id,
      storedConfig: session.configJson,
      incomingStyle,
      requestAiUpstream: body?.aiUpstream,
    });
    const generationConfig = await buildContinuationConfig(turn, pickPhotoMessageIds(body?.photoMessageIds));
    const message = await prisma.message.create({
      data: {
        contextId: id,
        role: body?.role || 'child',
        type: body?.type || 'text',
        rawText: text,
        transcript: text,
      },
    });

    const generation = await generateStoryFromIdeaDetailed(text, generationConfig);
    const generated = await saveStoryTurnResult(turn, message.id, generation.story);

    return {
      messageId: message.id,
      generatedId: generated.id,
      title: generation.story.title,
      storyProvider: generation.provider,
      commandApplied: false,
      commandMessage: null,
      config: turn.effectiveConfig,
    };
  });
};

export default contextMessagesRoute;
