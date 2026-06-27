import { FastifyPluginAsync } from 'fastify';
import { prisma } from '../../lib/db';
import {
  extractBearerToken,
  hashPassword,
  hashToken,
  isValidAccount,
  isValidPassword,
  issueAuthTokenBundle,
  normalizeAccount,
  normalizeInviteCode,
  verifyPassword,
} from '../../lib/auth';

const DISPLAY_NAME_MIN_LENGTH = 1;
const DISPLAY_NAME_MAX_LENGTH = 40;

function serializeUser(user: { id: string; displayName: string; account: string | null }) {
  return {
    id: user.id,
    displayName: user.displayName,
    account: user.account,
  };
}

function buildAuthResponse(
  user: { id: string; displayName: string; account: string | null },
  tokens: {
    accessToken: string;
    refreshToken: string;
    accessTokenExpiresAt: Date;
    refreshTokenExpiresAt: Date;
  },
) {
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt.toISOString(),
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt.toISOString(),
    user: serializeUser(user),
  };
}

function normalizeDisplayName(value: unknown) {
  return String(value ?? '').trim();
}

function isValidDisplayName(displayName: string) {
  return displayName.length >= DISPLAY_NAME_MIN_LENGTH && displayName.length <= DISPLAY_NAME_MAX_LENGTH;
}

const authRoute: FastifyPluginAsync = async (fastify) => {
  fastify.post('/auth/register', async (request, reply) => {
    const body = request.body as { inviteCode?: string; displayName?: string; account?: string; password?: string };
    const inviteCode = normalizeInviteCode(body?.inviteCode || '');
    const displayName = normalizeDisplayName(body?.displayName);
    const account = normalizeAccount(body?.account || '');
    const password = String(body?.password || '');

    if (!inviteCode) {
      return reply.status(400).send({ error: 'invite_code_required' });
    }

    if (!displayName) {
      return reply.status(400).send({ error: 'display_name_required' });
    }

    if (!isValidDisplayName(displayName)) {
      return reply.status(400).send({ error: 'display_name_invalid' });
    }

    if (!account) {
      return reply.status(400).send({ error: 'account_required' });
    }

    if (!isValidAccount(account)) {
      return reply.status(400).send({ error: 'account_invalid' });
    }

    if (!password) {
      return reply.status(400).send({ error: 'password_required' });
    }

    if (!isValidPassword(password)) {
      return reply.status(400).send({ error: 'password_too_short' });
    }

    const invite = await prisma.inviteCode.findUnique({
      where: { code: inviteCode },
      include: { user: true },
    });

    if (!invite || invite.isDisabled) {
      return reply.status(401).send({ error: 'invite_code_invalid' });
    }

    if (invite.userId) {
      return reply.status(409).send({ error: 'invite_code_already_used' });
    }

    const existingAccount = await prisma.user.findUnique({
      where: { account },
      select: { id: true },
    });

    if (existingAccount) {
      return reply.status(409).send({ error: 'account_taken' });
    }

    const passwordHash = await hashPassword(password);
    const issued = issueAuthTokenBundle();

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          displayName,
          account,
          passwordHash,
        },
      });

      await tx.inviteCode.update({
        where: { id: invite.id },
        data: {
          userId: user.id,
          lastUsedAt: new Date(),
        },
      });

      await tx.authSession.create({
        data: {
          userId: user.id,
          accessTokenHash: issued.accessTokenHash,
          refreshTokenHash: issued.refreshTokenHash,
          accessTokenExpiresAt: issued.accessTokenExpiresAt,
          refreshTokenExpiresAt: issued.refreshTokenExpiresAt,
        },
      });

      return user;
    });

    return {
      ...buildAuthResponse(result, issued),
      inviteCode: invite.code,
    };
  });

  fastify.post('/auth/login', async (request, reply) => {
    const body = request.body as { account?: string; password?: string };
    const account = normalizeAccount(body?.account || '');
    const password = String(body?.password || '');

    if (!account) {
      return reply.status(400).send({ error: 'account_required' });
    }

    if (!password) {
      return reply.status(400).send({ error: 'password_required' });
    }

    const user = await prisma.user.findUnique({
      where: { account },
    });

    const passwordMatched = await verifyPassword(password, user?.passwordHash);
    if (!user || !passwordMatched) {
      return reply.status(401).send({ error: 'invalid_credentials' });
    }

    const issued = issueAuthTokenBundle();
    await prisma.authSession.create({
      data: {
        userId: user.id,
        accessTokenHash: issued.accessTokenHash,
        refreshTokenHash: issued.refreshTokenHash,
        accessTokenExpiresAt: issued.accessTokenExpiresAt,
        refreshTokenExpiresAt: issued.refreshTokenExpiresAt,
      },
    });

    return buildAuthResponse(user, issued);
  });

  fastify.post('/auth/refresh', async (request, reply) => {
    const body = request.body as { refreshToken?: string };
    const refreshToken = String(body?.refreshToken || '').trim();

    if (!refreshToken) {
      return reply.status(400).send({ error: 'refresh_token_required' });
    }

    const session = await prisma.authSession.findFirst({
      where: {
        refreshTokenHash: hashToken(refreshToken),
        refreshTokenExpiresAt: {
          gt: new Date(),
        },
        revokedAt: null,
      },
      include: {
        user: true,
      },
    });

    if (!session?.user) {
      return reply.status(401).send({ error: 'refresh_token_invalid' });
    }

    const issued = issueAuthTokenBundle();
    await prisma.authSession.update({
      where: { id: session.id },
      data: {
        accessTokenHash: issued.accessTokenHash,
        refreshTokenHash: issued.refreshTokenHash,
        accessTokenExpiresAt: issued.accessTokenExpiresAt,
        refreshTokenExpiresAt: issued.refreshTokenExpiresAt,
        lastUsedAt: new Date(),
      },
    });

    return buildAuthResponse(session.user, issued);
  });

  fastify.post('/auth/invite-login', async (_request, reply) => {
    return reply.status(410).send({ error: 'invite_login_deprecated' });
  });

  fastify.get('/auth/me', { preHandler: fastify.requireAuth }, async (request, reply) => {
    if (!request.authUser) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    return {
      user: request.authUser,
    };
  });

  fastify.patch('/auth/me', { preHandler: fastify.requireAuth }, async (request, reply) => {
    if (!request.authUser) {
      return reply.status(401).send({ error: 'unauthorized' });
    }

    const body = request.body as { displayName?: string } | undefined;
    const displayName = normalizeDisplayName(body?.displayName);

    if (!displayName) {
      return reply.status(400).send({ error: 'display_name_required' });
    }

    if (!isValidDisplayName(displayName)) {
      return reply.status(400).send({ error: 'display_name_invalid' });
    }

    const user = await prisma.user.update({
      where: { id: request.authUser.id },
      data: { displayName },
      select: {
        id: true,
        displayName: true,
        account: true,
      },
    });

    request.authUser = serializeUser(user);

    return {
      user: request.authUser,
    };
  });

  fastify.post('/auth/logout', async (request, reply) => {
    const body = request.body as { refreshToken?: string } | undefined;
    const accessToken = extractBearerToken(request.headers.authorization);
    const refreshToken = String(body?.refreshToken || '').trim();

    const session = accessToken
      ? await prisma.authSession.findFirst({
          where: {
            accessTokenHash: hashToken(accessToken),
            revokedAt: null,
          },
          select: { id: true },
        })
      : refreshToken
        ? await prisma.authSession.findFirst({
            where: {
              refreshTokenHash: hashToken(refreshToken),
              revokedAt: null,
            },
            select: { id: true },
          })
        : null;

    if (session) {
      await prisma.authSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
    }

    return { ok: true };
  });
};

export default authRoute;
