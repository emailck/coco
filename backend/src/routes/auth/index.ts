import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import { generateSessionToken, hashToken, normalizeInviteCode } from '../../lib/auth';

const authRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/auth/invite-login', async (request, reply) => {
    const body = request.body as { inviteCode?: string; displayName?: string };
    const inviteCode = normalizeInviteCode(body?.inviteCode || '');
    const displayName = body?.displayName?.trim();

    if (!inviteCode) {
      return reply.status(400).send({ error: 'invite_code_required' });
    }

    const invite = await prisma.inviteCode.findUnique({
      where: { code: inviteCode },
      include: { user: true },
    });

    if (!invite || invite.isDisabled) {
      return reply.status(401).send({ error: 'invite_code_invalid' });
    }

    const token = generateSessionToken();
    const tokenHash = hashToken(token);

    let user = invite.user;
    let isNewUser = false;

    if (!user) {
      if (!displayName) {
        return reply.status(400).send({ error: 'display_name_required' });
      }

      const result = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            displayName,
          },
        });

        await tx.inviteCode.update({
          where: { id: invite.id },
          data: {
            userId: createdUser.id,
            lastUsedAt: new Date(),
          },
        });

        const session = await tx.authSession.create({
          data: {
            userId: createdUser.id,
            tokenHash,
          },
        });

        return { createdUser, session };
      });

      user = result.createdUser;
      isNewUser = true;
    } else {
      await prisma.$transaction([
        prisma.inviteCode.update({
          where: { id: invite.id },
          data: { lastUsedAt: new Date() },
        }),
        prisma.authSession.create({
          data: {
            userId: user.id,
            tokenHash,
          },
        }),
      ]);
    }

    return {
      token,
      isNewUser,
      user: {
        id: user.id,
        displayName: user.displayName,
      },
      inviteCode: invite.code,
    };
  });

  fastify.get('/auth/me', { preHandler: fastify.requireAuth }, async (request, reply) => {
    if (!request.authUser) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    return {
      user: request.authUser,
    };
  });

  fastify.post('/auth/logout', { preHandler: fastify.requireAuth }, async (request, reply) => {
    if (!request.authSessionId) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    await prisma.authSession.update({
      where: { id: request.authSessionId },
      data: { revokedAt: new Date() },
    });

    return { ok: true };
  });
};

export default authRoute;
