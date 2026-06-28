import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig, withRuntimeAiUpstream } from '../../services/session-config';
import { streamStoryFromIdeaWithProvider, type StoryStreamEvent } from '../../services/streaming-story-generator';
import { generateStoryFromIdeaDetailed } from '../../services/story-generator';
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

function writeEvent(reply: { raw: NodeJS.WritableStream }, event: unknown) {
  reply.raw.write(`${JSON.stringify(event)}\n`);
}

const contextStreamMessagesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/messages/stream', { preHandler: fastify.requireAuth }, async (request, reply) => {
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

    reply.raw.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });

    const currentConfig = normalizeSessionStoryConfig(session.configJson);
    const effectiveConfig = mergeSessionStoryConfig(currentConfig, { style: incomingStyle });

    try {
      if (incomingStyle && incomingStyle !== currentConfig.style) {
        await prisma.creativeSession.update({
          where: { id },
          data: { configJson: effectiveConfig },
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
      const streamedEvents: StoryStreamEvent[] = [];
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
      const result = await streamStoryFromIdeaWithProvider(text, generationConfig, (event) => {
        streamedEvents.push(event);
        writeEvent(reply, { event: 'story', data: event });
      });

      const generation = result || await generateStoryFromIdeaDetailed(text, generationConfig);
      const story = generation.story;
      const provider = generation.provider;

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

      if (!result) {
        writeEvent(reply, { event: 'story', data: { type: 'title', text: story.title } });
        writeEvent(reply, { event: 'story', data: { type: 'summary', text: story.sparkSummary } });
        for (const sentence of story.microStory.split(/(?<=[。！？!?])/).map((part) => part.trim()).filter(Boolean)) {
          writeEvent(reply, { event: 'story', data: { type: 'sentence', text: sentence } });
        }
        for (const question of story.parentQuestions) {
          writeEvent(reply, { event: 'story', data: { type: 'question', text: question } });
        }
      }

      writeEvent(reply, {
        event: 'done',
        data: {
          messageId: message.id,
          generatedId: generated.id,
          title: story.title,
          storyProvider: provider,
          config: effectiveConfig,
        },
      });
    } catch (error) {
      fastify.log.error(error, 'POST /contexts/:id/messages/stream failed');
      writeEvent(reply, { event: 'error', error: error instanceof Error ? error.message : 'stream_failed' });
    } finally {
      reply.raw.end();
    }

    return reply;
  });
};

export default contextStreamMessagesRoute;
