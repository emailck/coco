import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { buildStoryOutputFromStoredItem, generateStoryFromIdeaDetailed, reviseStoryDetailed, type StoryOutput } from '../../services/story-generator';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig, withRuntimeAiUpstream } from '../../services/session-config';
import { buildSessionContextTurns } from '../../services/session-context';
import { streamStoryFromIdeaWithProvider, type StoryStreamEvent } from '../../services/streaming-story-generator';
import { transcribeAudio } from '../../services/transcription';
import { synthesizeSpeech } from '../../services/mimo-tts';
import { toRuntimeAiUpstream } from '../../services/ai-upstream-settings';
import { commitUploadFile, removeUncommittedUpload, saveUploadFile } from '../../services/upload-storage';
import { loadUploadLimitsConfig } from '../../config/upload-limits';

function pickStyle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function writeStreamEvent(reply: { raw: NodeJS.WritableStream }, event: unknown) {
  reply.raw.write(`${JSON.stringify(event)}\n`);
}

const { maxImageUploadBytes: MAX_IMAGE_UPLOAD_BYTES, maxAudioUploadBytes: MAX_AUDIO_UPLOAD_BYTES } = loadUploadLimitsConfig();

function rollbackPendingUpload(fastify: { log: { error: (value: unknown, message?: string) => void } }, savedPath: string | null) {
  if (!savedPath) return;
  try {
    removeUncommittedUpload(savedPath);
  } catch (error) {
    fastify.log.error({ err: error, savedPath }, 'failed to roll back uncommitted upload');
  }
}

async function commitMessageUpload(
  fastify: { log: { error: (value: unknown, message?: string) => void } },
  messageId: string,
  upload: { savedPath: string; finalPath: string },
) {
  try {
    commitUploadFile(upload);
  } catch (error) {
    try {
      await prisma.message.delete({ where: { id: messageId } });
    } catch (deleteError) {
      fastify.log.error({ err: deleteError, messageId }, 'failed to roll back message after upload commit failure');
    }
    throw error;
  }
}

function pickPhotoMessageIds(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim()).slice(-3)
    : [];
}

const mediaRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/media/upload-image', { preHandler: fastify.requireAuth }, async (request, reply) => {
    let pendingUploadPath: string | null = null;
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const body = request.body as {
        filename?: string;
        contentBase64?: string;
        mimeType?: string;
        childId?: string;
        contextId?: string;
        role?: 'child' | 'parent' | 'system';
      };
      const contentBase64 = body?.contentBase64?.trim();
      const mimeType = body?.mimeType?.trim() || 'image/jpeg';
      const childId = body?.childId?.trim() || 'default-child';
      const role = body?.role || 'child';

      if (!contentBase64) {
        return reply.status(400).send({ error: 'contentBase64 is required' });
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        return reply.status(400).send({ error: 'unsupported_image_type' });
      }

      const saved = saveUploadFile(body?.filename?.trim() || 'photo.jpg', 'photo', contentBase64, MAX_IMAGE_UPLOAD_BYTES);
      if (!saved) {
        return reply.status(400).send({ error: 'invalid_image_upload' });
      }
      const { safeName, savedPath, finalPath } = saved;
      pendingUploadPath = savedPath;

      let contextId = body?.contextId?.trim();
      if (!contextId) {
        const context = await prisma.creativeSession.create({
          data: {
            userId,
            childId,
            title: '新的照片创作',
            summary: '已添加照片，等待孩子补一句文字或语音。',
            configJson: normalizeSessionStoryConfig(null),
          },
        });
        contextId = context.id;
      } else {
        const existing = await prisma.creativeSession.findFirst({
          where: { id: contextId, userId },
          select: { id: true },
        });

        if (!existing) {
          return reply.status(404).send({ error: 'context not found' });
        }
      }

      const message = await prisma.message.create({
        data: {
          contextId,
          role,
          type: 'image',
          rawText: mimeType,
          transcript: '添加了一张照片',
          mediaUrl: finalPath,
        },
      });
      await commitMessageUpload(fastify, message.id, saved);
      pendingUploadPath = null;

      await prisma.creativeSession.update({
        where: { id: contextId },
        data: {
          title: '新的照片创作',
          summary: '已添加照片，等待孩子补一句文字或语音。',
        },
      });

      return {
        ok: true,
        filename: safeName,
        contextId,
        messageId: message.id,
        mimeType,
      };
    } catch (error) {
      fastify.log.error(error, 'POST /media/upload-image failed');
      return reply.status(500).send({ error: 'upload_image_failed' });
    } finally {
      rollbackPendingUpload(fastify, pendingUploadPath);
    }
  });

  fastify.post('/media/upload-audio', { preHandler: fastify.requireAuth }, async (request, reply) => {
    let pendingUploadPath: string | null = null;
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
        style?: string;
        aiUpstream?: unknown;
        photoMessageIds?: string[];
      };
      const filename = body?.filename?.trim() || `audio-${randomUUID()}.bin`;
      const contentBase64 = body?.contentBase64?.trim();
      const childId = body?.childId?.trim() || 'default-child';
      const role = body?.role || 'child';
      const intent = body?.intent === 'adjust' ? 'adjust' : 'continue';
      const incomingStyle = pickStyle(body?.style);
    const photoMessageIds = pickPhotoMessageIds(body?.photoMessageIds);

      if (!contentBase64) {
        return reply.status(400).send({ error: 'contentBase64 is required' });
      }

      const saved = saveUploadFile(filename, 'audio', contentBase64, MAX_AUDIO_UPLOAD_BYTES);
      if (!saved) {
        return reply.status(400).send({ error: 'invalid_audio_upload' });
      }
      const { safeName, savedPath, finalPath } = saved;
      pendingUploadPath = savedPath;

      let contextId = body?.contextId?.trim();
      if (!contextId) {
        const context = await prisma.creativeSession.create({
          data: {
            userId,
            childId,
            title: '新的语音创作',
            summary: '等待转写与生成结果',
            configJson: mergeSessionStoryConfig(normalizeSessionStoryConfig(null), { style: incomingStyle }),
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
        select: {
          configJson: true,
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          generatedItems: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      const currentConfig = normalizeSessionStoryConfig(context?.configJson);
      const effectiveConfig = mergeSessionStoryConfig(currentConfig, { style: incomingStyle });
      const userSettings = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiUpstreamJson: true },
      });

      if (contextId && incomingStyle && incomingStyle !== currentConfig.style) {
        await prisma.creativeSession.update({
          where: { id: contextId },
          data: {
            configJson: effectiveConfig,
          },
        });
      }

      const transcription = await transcribeAudio(savedPath);
      const transcript = transcription.transcript;

      const message = await prisma.message.create({
        data: {
          contextId,
          role,
          type: 'audio',
          mediaUrl: finalPath,
          transcript,
        },
      });
      await commitMessageUpload(fastify, message.id, saved);
      pendingUploadPath = null;

      let generated = null;
      let storyProvider: 'openai' | 'anthropic' | 'fallback' | null = null;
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
          generation = await reviseStoryDetailed(
            currentStory,
            transcript,
            withRuntimeAiUpstream(
              userSettings?.aiUpstreamJson ? { ...effectiveConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : effectiveConfig,
              body?.aiUpstream,
            ),
          );
        } else {
          const baseGenerationConfig = mergeSessionStoryConfig(effectiveConfig, {
            contextTurns: buildSessionContextTurns(context?.messages ?? [], context?.generatedItems ?? []),
        referenceImages: (context?.messages ?? [])
              .filter((item) => photoMessageIds.includes(item.id) && item.type === 'image' && item.mediaUrl)
              .map((item) => ({ path: item.mediaUrl as string, mimeType: item.rawText || undefined })),
          });
          const generationConfig = withRuntimeAiUpstream(
            userSettings?.aiUpstreamJson ? { ...baseGenerationConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : baseGenerationConfig,
            body?.aiUpstream,
          );
          generation = await generateStoryFromIdeaDetailed(transcript, generationConfig);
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
            configJson: effectiveConfig,
          },
        });
      }

      return {
        ok: true,
        filename: safeName,
        contextId,
        messageId: message.id,
        transcript,
        transcriptionStatus: transcription.status,
        transcriptionProvider: transcription.provider,
        transcriptionMode: transcription.mode,
        generatedId: generated?.id ?? null,
        storyStatus: generated ? 'generated' : 'skipped',
        storyProvider,
        config: effectiveConfig,
        intent,
      };
    } catch (error) {
      fastify.log.error(error, 'POST /media/upload-audio failed');
      return reply.status(500).send({ error: 'upload_audio_failed' });
    } finally {
      rollbackPendingUpload(fastify, pendingUploadPath);
    }
  });

  fastify.post('/media/upload-audio/stream', { preHandler: fastify.requireAuth }, async (request, reply) => {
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
      style?: string;
      aiUpstream?: unknown;
      photoMessageIds?: string[];
    };
    const filename = body?.filename?.trim() || `audio-${randomUUID()}.bin`;
    const contentBase64 = body?.contentBase64?.trim();
    const childId = body?.childId?.trim() || 'default-child';
    const role = body?.role || 'child';
    const intent = body?.intent === 'adjust' ? 'adjust' : 'continue';
    const incomingStyle = pickStyle(body?.style);
      const photoMessageIds = pickPhotoMessageIds(body?.photoMessageIds);

    if (!contentBase64) {
      return reply.status(400).send({ error: 'contentBase64 is required' });
    }
    if (intent === 'adjust') {
      return reply.status(400).send({ error: 'stream_adjust_not_supported' });
    }

    reply.raw.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });

    let pendingUploadPath: string | null = null;
    try {
      const saved = saveUploadFile(filename, 'audio', contentBase64, MAX_AUDIO_UPLOAD_BYTES);
      if (!saved) {
        writeStreamEvent(reply, { event: 'error', error: 'invalid_audio_upload' });
        return;
      }
      const { savedPath, finalPath } = saved;
      pendingUploadPath = savedPath;

      let contextId = body?.contextId?.trim();
      if (!contextId) {
        const context = await prisma.creativeSession.create({
          data: {
            userId,
            childId,
            title: '新的语音创作',
            summary: '等待转写与生成结果',
            configJson: mergeSessionStoryConfig(normalizeSessionStoryConfig(null), { style: incomingStyle }),
          },
        });
        contextId = context.id;
      } else {
        const existing = await prisma.creativeSession.findFirst({
          where: { id: contextId, userId },
          select: { id: true },
        });

        if (!existing) {
          writeStreamEvent(reply, { event: 'error', error: 'context not found' });
          return;
        }
      }

      const context = await prisma.creativeSession.findFirst({
        where: { id: contextId, userId },
        select: {
          configJson: true,
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          generatedItems: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      const currentConfig = normalizeSessionStoryConfig(context?.configJson);
      const effectiveConfig = mergeSessionStoryConfig(currentConfig, { style: incomingStyle });
      const userSettings = await prisma.user.findUnique({
        where: { id: userId },
        select: { aiUpstreamJson: true },
      });

      if (incomingStyle && incomingStyle !== currentConfig.style) {
        await prisma.creativeSession.update({
          where: { id: contextId },
          data: {
            configJson: effectiveConfig,
          },
        });
      }

      const transcription = await transcribeAudio(savedPath);
      const transcript = transcription.transcript;

      const message = await prisma.message.create({
        data: {
          contextId,
          role,
          type: 'audio',
          mediaUrl: finalPath,
          transcript,
        },
      });
      await commitMessageUpload(fastify, message.id, saved);
      pendingUploadPath = null;

      writeStreamEvent(reply, {
        event: 'transcript',
        data: {
          contextId,
          messageId: message.id,
          transcript,
          transcriptionStatus: transcription.status,
          transcriptionProvider: transcription.provider,
          transcriptionMode: transcription.mode,
        },
      });

      if (!transcript) {
        writeStreamEvent(reply, {
          event: 'done',
          data: {
            contextId,
            messageId: message.id,
            generatedId: null,
            storyProvider: null,
            storyStatus: 'skipped',
            transcript,
            transcriptionStatus: transcription.status,
            transcriptionProvider: transcription.provider,
            config: effectiveConfig,
          },
        });
        return;
      }

      const streamedEvents: StoryStreamEvent[] = [];
      const baseGenerationConfig = mergeSessionStoryConfig(effectiveConfig, {
        contextTurns: buildSessionContextTurns(context?.messages ?? [], context?.generatedItems ?? []),
            referenceImages: (context?.messages ?? [])
              .filter((item) => photoMessageIds.includes(item.id) && item.type === 'image' && item.mediaUrl)
              .map((item) => ({ path: item.mediaUrl as string, mimeType: item.rawText || undefined })),
      });
      const generationConfig = withRuntimeAiUpstream(
        userSettings?.aiUpstreamJson ? { ...baseGenerationConfig, aiUpstream: toRuntimeAiUpstream(userSettings.aiUpstreamJson) } : baseGenerationConfig,
        body?.aiUpstream,
      );
      const result = await streamStoryFromIdeaWithProvider(transcript, generationConfig, (event) => {
        streamedEvents.push(event);
        writeStreamEvent(reply, { event: 'story', data: event });
      });

      const generation = result || await generateStoryFromIdeaDetailed(transcript, generationConfig);
      const story = generation.story;
      const storyProvider = generation.provider;

      const generated = await prisma.generatedItem.create({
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
          configJson: effectiveConfig,
        },
      });

      if (!result) {
        writeStreamEvent(reply, { event: 'story', data: { type: 'title', text: story.title } });
        writeStreamEvent(reply, { event: 'story', data: { type: 'summary', text: story.sparkSummary } });
        for (const sentence of story.microStory.split(/(?<=[。！？!?])/).map((part) => part.trim()).filter(Boolean)) {
          writeStreamEvent(reply, { event: 'story', data: { type: 'sentence', text: sentence } });
        }
        for (const question of story.parentQuestions) {
          writeStreamEvent(reply, { event: 'story', data: { type: 'question', text: question } });
        }
      }

      writeStreamEvent(reply, {
        event: 'done',
        data: {
          contextId,
          messageId: message.id,
          generatedId: generated.id,
          title: story.title,
          storyStatus: 'generated',
          storyProvider,
          transcript,
          transcriptionStatus: transcription.status,
          transcriptionProvider: transcription.provider,
          config: effectiveConfig,
        },
      });
    } catch (error) {
      fastify.log.error(error, 'POST /media/upload-audio/stream failed');
      writeStreamEvent(reply, { event: 'error', error: 'upload_audio_stream_failed' });
    } finally {
      rollbackPendingUpload(fastify, pendingUploadPath);
      reply.raw.end();
    }

    return reply;
  });

  fastify.post('/media/tts', { preHandler: fastify.requireAuth }, async (request, reply) => {
    try {
      const userId = request.authUser?.id;
      if (!userId) {
        return reply.status(401).send({ error: 'unauthorized' });
      }

      const body = request.body as { text?: string; generatedId?: string };
      const text = body?.text?.trim();
      if (!text) {
        return reply.status(400).send({ error: 'text is required' });
      }

      if (body?.generatedId) {
        const generated = await prisma.generatedItem.findFirst({
          where: {
            id: body.generatedId,
            context: { userId },
          },
          select: { id: true },
        });
        if (!generated) {
          return reply.status(404).send({ error: 'generated item not found' });
        }
      }

      const tts = await synthesizeSpeech(text);
      return {
        ok: tts.status === 'success',
        ttsStatus: tts.status,
        ttsProvider: tts.provider,
        audioBase64: tts.audioBase64,
        format: tts.format,
        voice: tts.voice,
        error: tts.error,
      };
    } catch (error) {
      fastify.log.error(error, 'POST /media/tts failed');
      return reply.status(500).send({ error: 'tts_failed' });
    }
  });

};

export default mediaRoute;

