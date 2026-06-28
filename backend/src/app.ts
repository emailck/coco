import { FastifyPluginAsync, FastifyServerOptions } from 'fastify';
import root from './routes/root';
import health from './routes/health';
import contextsRoute from './routes/contexts/index';
import contextMessagesRoute from './routes/contexts/messages';
import contextStreamMessagesRoute from './routes/contexts/stream-messages';
import contextReviseRoute from './routes/contexts/revise';
import universeRoute from './routes/universe/index';
import mediaRoute from './routes/media/index';
import authPlugin from './plugins/auth';
import authRoute from './routes/auth/index';
import adminInviteCodesRoute from './routes/admin/invite-codes';
import aiUpstreamSettingsRoute from './routes/settings/ai-upstream';

export interface AppOptions extends FastifyServerOptions {}

const options: AppOptions = {};

const app: FastifyPluginAsync<AppOptions> = async (fastify): Promise<void> => {
  await fastify.register(authPlugin);
  await fastify.register(root);
  await fastify.register(health);
  await fastify.register(authRoute);
  await fastify.register(adminInviteCodesRoute);
  await fastify.register(aiUpstreamSettingsRoute);
  await fastify.register(contextsRoute);
  await fastify.register(contextMessagesRoute);
  await fastify.register(contextStreamMessagesRoute);
  await fastify.register(contextReviseRoute);
  await fastify.register(universeRoute);
  await fastify.register(mediaRoute);
};

export default app;
export { app, options };
