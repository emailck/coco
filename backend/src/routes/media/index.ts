import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { buildStoryOutputFromStoredItem, generateStoryFromIdeaDetailed, reviseStoryDetailed, type StoryOutput } from '../../services/story-generator';
import { normalizeSessionStoryConfig } from '../../services/session-config';
import { transcribeAudio } from '../../services/transcription';

const mediaRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/media/upload-audio', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const body = request.body as {
        filename?: string;
        contentBase64?: string;
        childId?: string;
        contextId?: string;
        role?: 'child' | 'parent' | 'system';
        intent?: 'continue' | 'adjust';
      };
      const filename = body?.filename?.trim() || `audio-${randomUUID()}.bin`;
      const contentBase64 = body?.contentBase64?.trim();
      const childId = body?.childId?.trim() || 'default-child';
      const role = body?.role || 'child';
      const intent = body?.intent === 'adjust' ? 'adjust' : 'continue';

      if (!contentBase64) {
        return reply.status(400).send({ error: 'contentBase64 is required' });
      }

      const uploadsDir = path.join(process.cwd(), 'uploads');
      fs.mkdirSync(uploadsDir, { recursive: true });

      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const savedPath = path.join(uploadsDir, safeName);
      fs.writeFileSync(savedPath, Buffer.from(contentBase64, 'base64'));

      let contextId = body?.contextId?.trim();
      if (!contextId) {
        const context = await prisma.creativeSession.create({
          data: {
            userId,
            childId,
            title: '新的语音创作',
            summary: '等待转写与生成结果',
            configJson: {},
          },
        });
        contextId = context.id;
      } else {
        const existing = await prisma.creativeSession.findFirst({
          where: { id: contextId, userId },
          select: { id: true, configJson: true },
        });

        if (!existing) {
          return reply.status(404).send({ error: 'context not found' });
        }
      }

      const context = await prisma.creativeSession.findFirst({
        where: { id: contextId, userId },
        select: { configJson: true },
      });
      const currentConfig = normalizeSessionStoryConfig(context?.configJson);

      const transcription = await transcribeAudio(savedPath);
      const transcript = transcription.transcript;

      const message = await prisma.message.create({
        data: {
          contextId,
          role,
          type: 'audio',
          mediaUrl: savedPath,
          transcript,
        },
      });

      let generated = null;
      let storyProvider: 'openai' | 'fallback' | null = null;
      if (transcript) {
        let story: StoryOutput;
        let generation;

        if (intent === 'adjust') {
          const latestGenerated = await prisma.generatedItem.findFirst({
            where: { contextId },
            orderBy: { createdAt: 'desc' },
          });

          if (!latestGenerated) {
            return reply.status(400).send({ error: 'no_generated_item_to_adjust' });
          }

          const currentStory = buildStoryOutputFromStoredItem(latestGenerated);
          generation = await reviseStoryDetailed(currentStory, transcript, currentConfig);
        } else {
          generation = await generateStoryFromIdeaDetailed(transcript, currentConfig);
        }

        story = generation.story;
        storyProvider = generation.provider;
        generated = await prisma.generatedItem.create({
          data: {
            contextId,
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
          where: { id: contextId },
          data: {
            title: story.title,
            summary: story.sparkSummary,
          },
        });
      }

      return {
        ok: true,
        filename: safeName,
        savedPath,
        contextId,
        messageId: message.id,
        transcript,
        transcriptionStatus: transcription.status,
        transcriptionProvider: transcription.provider,
        transcriptionMode: transcription.mode,
        generatedId: generated?.id ?? null,
        storyStatus: generated ? 'generated' : 'skipped',
        storyProvider,
        config: currentConfig,
        intent,
      };
    } catch (error) {
      fastify.log.error(error, 'POST /media/upload-audio failed');
      return reply.status(500).send({ error: 'upload_audio_failed' });
    }
  });
};

export default mediaRoute;
