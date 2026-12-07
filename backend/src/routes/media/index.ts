import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { openNdjsonStream } from '../../lib/ndjson-stream';
import { pickPhotoMessageIds, pickStyle } from '../../lib/request-fields';
import { buildStoryOutputFromStoredItem, generateStoryFromIdeaDetailed, reviseStoryDetailed } from '../../services/story-generator';
import { mergeSessionStoryConfig, normalizeSessionStoryConfig } from '../../services/session-config';
import { buildContinuationConfig, prepareStoryTurn, saveStoryTurnResult, streamStoryTurn } from '../../services/story-turn';
import { transcribeAudio } from '../../services/transcription';
import { synthesizeSpeech } from '../../services/mimo-tts';
import { commitUploadFile, removeUncommittedUpload, saveUploadFile } from '../../services/upload-storage';
import { loadUploadLimitsConfig } from '../../config/upload-limits';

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

type AudioUploadBody = {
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

function parseAudioUploadBody(raw: unknown) {
  const body = raw as AudioUploadBody | undefined;
  return {
    filename: body?.filename?.trim() || `audio-${randomUUID()}.bin`,
    contentBase64: body?.contentBase64?.trim(),
    childId: body?.childId?.trim() || 'default-child',
    contextId: body?.contextId?.trim(),
    role: body?.role || 'child',
    intent: body?.intent === 'adjust' ? 'adjust' as const : 'continue' as const,
    incomingStyle: pickStyle(body?.style),
    photoMessageIds: pickPhotoMessageIds(body?.photoMessageIds),
    aiUpstream: body?.aiUpstream,
  };
}

type AudioUploadInput = ReturnType<typeof parseAudioUploadBody>;

/** 语音创作所属会话：未传 contextId 时新建；传了则校验归属，不属于当前用户时返回 null */
async function resolveAudioContext(userId: string, input: AudioUploadInput) {
  if (!input.contextId) {
    const context = await prisma.creativeSession.create({
      data: {
        userId,
        childId: input.childId,
        title: '新的语音创作',
        summary: '等待转写与生成结果',
        configJson: mergeSessionStoryConfig(normalizeSessionStoryConfig(null), { style: input.incomingStyle ?? undefined }),
      },
    });
    return { contextId: context.id, storedConfig: context.configJson as unknown };
  }

  const existing = await prisma.creativeSession.findFirst({
    where: { id: input.contextId, userId },
    select: { configJson: true },
  });
  return existing ? { contextId: input.contextId, storedConfig: existing.configJson as unknown } : null;
}

/** 转写语音并写入消息；写入成功后把上传文件从 pending 区提交到正式目录 */
async function transcribeAndSaveAudioMessage(
  fastify: { log: { error: (value: unknown, message?: string) => void } },
  contextId: string,
  role: AudioUploadInput['role'],
  upload: { savedPath: string; finalPath: string },
) {
  const transcription = await transcribeAudio(upload.savedPath);
  const message = await prisma.message.create({
    data: {
      contextId,
      role,
      type: 'audio',
      mediaUrl: upload.finalPath,
      transcript: transcription.transcript,
    },
  });
  await commitMessageUpload(fastify, message.id, upload);
  return { message, transcription };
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

      const input = parseAudioUploadBody(request.body);
      if (!input.contentBase64) {
        return reply.status(400).send({ error: 'contentBase64 is required' });
      }

      const saved = saveUploadFile(input.filename, 'audio', input.contentBase64, MAX_AUDIO_UPLOAD_BYTES);
      if (!saved) {
        return reply.status(400).send({ error: 'invalid_audio_upload' });
      }
      pendingUploadPath = saved.savedPath;

      const context = await resolveAudioContext(userId, input);
      if (!context) {
        return reply.status(404).send({ error: 'context not found' });
      }
      const turn = await prepareStoryTurn({
        userId,
        contextId: context.contextId,
        storedConfig: context.storedConfig,
        incomingStyle: input.incomingStyle,
        requestAiUpstream: input.aiUpstream,
      });
      // 续写需在写入语音消息之前加载历史；改写只基于上一版故事，不带历史
      const generationConfig = input.intent === 'continue'
        ? await buildContinuationConfig(turn, input.photoMessageIds)
        : turn.withAiUpstream(turn.effectiveConfig);

      const { message, transcription } = await transcribeAndSaveAudioMessage(fastify, context.contextId, input.role, saved);
      pendingUploadPath = null;
      const transcript = transcription.transcript;

      let generated = null;
      let storyProvider: 'openai' | 'anthropic' | 'fallback' | null = null;
      if (transcript) {
        let generation;
        if (input.intent === 'adjust') {
          const latestGenerated = await prisma.generatedItem.findFirst({
            where: { contextId: context.contextId },
            orderBy: { createdAt: 'desc' },
          });
          if (!latestGenerated) {
            return reply.status(400).send({ error: 'no_generated_item_to_adjust' });
          }
          generation = await reviseStoryDetailed(buildStoryOutputFromStoredItem(latestGenerated), transcript, generationConfig);
        } else {
          generation = await generateStoryFromIdeaDetailed(transcript, generationConfig);
        }

        storyProvider = generation.provider;
        generated = await saveStoryTurnResult(turn, message.id, generation.story);
      }

      return {
        ok: true,
        filename: saved.safeName,
        contextId: context.contextId,
        messageId: message.id,
        transcript,
        transcriptionStatus: transcription.status,
        transcriptionProvider: transcription.provider,
        transcriptionMode: transcription.mode,
        generatedId: generated?.id ?? null,
        storyStatus: generated ? 'generated' : 'skipped',
        storyProvider,
        config: turn.effectiveConfig,
        intent: input.intent,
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

    const input = parseAudioUploadBody(request.body);
    if (!input.contentBase64) {
      return reply.status(400).send({ error: 'contentBase64 is required' });
    }
    if (input.intent === 'adjust') {
      return reply.status(400).send({ error: 'stream_adjust_not_supported' });
    }

    const stream = openNdjsonStream(reply.raw);
    let pendingUploadPath: string | null = null;
    try {
      const saved = saveUploadFile(input.filename, 'audio', input.contentBase64, MAX_AUDIO_UPLOAD_BYTES);
      if (!saved) {
        stream.write({ event: 'error', error: 'invalid_audio_upload' });
        return reply;
      }
      pendingUploadPath = saved.savedPath;

      const context = await resolveAudioContext(userId, input);
      if (!context) {
        stream.write({ event: 'error', error: 'context not found' });
        return reply;
      }
      const { contextId } = context;
      const turn = await prepareStoryTurn({
        userId,
        contextId,
        storedConfig: context.storedConfig,
        incomingStyle: input.incomingStyle,
        requestAiUpstream: input.aiUpstream,
      });
      const generationConfig = await buildContinuationConfig(turn, input.photoMessageIds);

      const { message, transcription } = await transcribeAndSaveAudioMessage(fastify, contextId, input.role, saved);
      pendingUploadPath = null;
      const transcript = transcription.transcript;

      stream.write({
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
        stream.write({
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
            config: turn.effectiveConfig,
          },
        });
        return reply;
      }

      // 客户端已断开（含转写期间断开）：保留语音消息，但不再生成、不落库结果
      const generation = await streamStoryTurn(transcript, generationConfig, stream);
      if (!generation) {
        fastify.log.info({ contextId, messageId: message.id }, 'client disconnected, story generation cancelled');
        return reply;
      }

      const generated = await saveStoryTurnResult(turn, message.id, generation.story);
      stream.write({
        event: 'done',
        data: {
          contextId,
          messageId: message.id,
          generatedId: generated.id,
          title: generation.story.title,
          storyStatus: 'generated',
          storyProvider: generation.provider,
          transcript,
          transcriptionStatus: transcription.status,
          transcriptionProvider: transcription.provider,
          config: turn.effectiveConfig,
        },
      });
    } catch (error) {
      fastify.log.error(error, 'POST /media/upload-audio/stream failed');
      stream.write({ event: 'error', error: 'upload_audio_stream_failed' });
    } finally {
      rollbackPendingUpload(fastify, pendingUploadPath);
      stream.end();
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

