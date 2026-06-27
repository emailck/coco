import Fastify from 'fastify';
import app from './app';
import { warmupLocalTranscriptionWorker } from './services/local-transcription';

async function start() {
  const fastify = Fastify({ logger: true });
  await fastify.register(app);
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST?.trim() || '0.0.0.0';

  try {
    await fastify.listen({ port, host });
    warmupLocalTranscriptionWorker();
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

void start();
