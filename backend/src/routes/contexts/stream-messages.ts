import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { openNdjsonStream } from '../../lib/ndjson-stream';
import { pickPhotoMessageIds, pickStyle } from '../../lib/request-fields';
import { buildContinuationConfig, prepareStoryTurn, saveStoryTurnResult, streamStoryTurn } from '../../services/story-turn';

const contextStreamMessagesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/contexts/:id/messages/stream', { preHandler: fastify.requireAuth }, async (request, reply) => {
    const userId = request.authUser?.id;
    if (!userId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const { id } = request.params as { id: string };
    const body = request.body as { role?: 'child' | 'parent' | 'system'; type?: 'text' | 'audio' | 'image'; text?: string; style?: string; photoMessageIds?: string[]; aiUpstream?: unknown };
    const text = body?.text?.trim();

    if (!text) {
      return reply.status(400).send({ error: 'text is required' });
    }

    const session = await prisma.creativeSession.findFirst({
      where: { id, userId },
      select: { configJson: true },
    });
    if (!session) {
      return reply.status(404).send({ error: 'context not found' });
    }

    const stream = openNdjsonStream(reply.raw);
    try {
      const turn = await prepareStoryTurn({
        userId,
        contextId: id,
        storedConfig: session.configJson,
        incomingStyle: pickStyle(body?.style),
        requestAiUpstream: body?.aiUpstream,
      });
      const generationConfig = await buildContinuationConfig(turn, pickPhotoMessageIds(body?.photoMessageIds));
      // 孩子的输入即使生成被中断也要保留，下次续写时会作为上下文带入
      const message = await prisma.message.create({
        data: {
          contextId: id,
          role: body?.role || 'child',
          type: body?.type || 'text',
          rawText: text,
          transcript: text,
        },
      });

      const generation = await streamStoryTurn(text, generationConfig, stream);
      if (!generation) {
        fastify.log.info({ contextId: id, messageId: message.id }, 'client disconnected, story generation cancelled');
        return reply;
      }

      const generated = await saveStoryTurnResult(turn, message.id, generation.story);
      stream.write({
        event: 'done',
        data: {
          messageId: message.id,
          generatedId: generated.id,
          title: generation.story.title,
          storyProvider: generation.provider,
          config: turn.effectiveConfig,
        },
      });
    } catch (error) {
      fastify.log.error(error, 'POST /contexts/:id/messages/stream failed');
      stream.write({ event: 'error', error: error instanceof Error ? error.message : 'stream_failed' });
    } finally {
      stream.end();
    }

    return reply;
  });
};

export default contextStreamMessagesRoute;
