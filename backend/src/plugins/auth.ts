import fp from 'fastify-plugin';
import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '../lib/db';
import { extractBearerToken, hashToken } from '../lib/auth';

type AuthenticatedUser = {
  id: string;
  displayName: string;
  account: string | null;
};

declare module 'fastify' {
  interface FastifyRequest {
    authUser: AuthenticatedUser | null;
    authSessionId: string | null;
  }

  interface FastifyInstance {
    requireAuth: (request: import('fastify').FastifyRequest, reply: import('fastify').FastifyReply) => Promise<void>;
    requireAdmin: (request: import('fastify').FastifyRequest, reply: import('fastify').FastifyReply) => Promise<void>;
  }
}

const authPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.decorateRequest('authUser', null);
  fastify.decorateRequest('authSessionId', null);

  fastify.decorate('requireAuth', async function requireAuth(request, reply) {
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      await reply.status(401).send({ error: 'unauthorized' });
      return;
    }

    const session = await prisma.authSession.findFirst({
      where: {
        accessTokenHash: hashToken(token),
        accessTokenExpiresAt: {
          gt: new Date(),
        },
        revokedAt: null,
      },
      include: {
        user: true,
      },
    });

    if (!session?.user) {
      await reply.status(401).send({ error: 'unauthorized' });
      return;
    }

    request.authUser = {
      id: session.user.id,
      displayName: session.user.displayName,
      account: session.user.account,
    };
    request.authSessionId = session.id;

    void prisma.authSession.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date() },
    });
  });

  fastify.decorate('requireAdmin', async function requireAdmin(request, reply) {
    const configured = process.env.ADMIN_API_KEY?.trim();
    if (!configured) {
      await reply.status(503).send({ error: 'admin_key_missing' });
      return;
    }

    const headerKey = request.headers['x-admin-key'];
    const adminKey =
      (Array.isArray(headerKey) ? headerKey[0] : headerKey)?.trim() ||
      extractBearerToken(request.headers.authorization);

    if (!adminKey || adminKey !== configured) {
      await reply.status(401).send({ error: 'admin_unauthorized' });
      return;
    }
  });
};

export default fp(authPlugin);
