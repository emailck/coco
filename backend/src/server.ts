import Fastify from 'fastify';
import app from './app';
import { warmupLocalTranscriptionWorker } from './services/local-transcription';

async function start() {
  const fastify = Fastify({
    logger: true,
    bodyLimit: Number(process.env.BODY_LIMIT_BYTES || 8 * 1024 * 1024),
    trustProxy: process.env.TRUST_PROXY === 'true',
  });
  await fastify.register(app);
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST?.trim() || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

  try {
    await fastify.listen({ port, host });
    warmupLocalTranscriptionWorker();
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

void start();
