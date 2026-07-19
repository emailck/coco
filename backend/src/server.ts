import Fastify from 'fastify';
import app from './app';
import { loadUploadLimitsConfig } from './config/upload-limits';
import { startUploadCleanupScheduler } from './services/upload-storage';

async function start() {
  const uploadLimits = loadUploadLimitsConfig();
  const fastify = Fastify({
    logger: true,
    bodyLimit: uploadLimits.bodyLimitBytes,
    trustProxy: process.env.TRUST_PROXY === 'true',
  });
  await fastify.register(app);
  const stopUploadCleanup = startUploadCleanupScheduler(fastify.log);
  fastify.addHook('onClose', async () => stopUploadCleanup());
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST?.trim() || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

  try {
    await fastify.listen({ port, host });
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

void start();
