import { FastifyPluginAsync } from 'fastify';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db';
import { generateInviteCode } from '../../lib/auth';

async function createUniqueInviteCode(note?: string) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateInviteCode();
    try {
      return await prisma.inviteCode.create({
        data: {
          code,
          note,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        continue;
      }
      throw error;
    }
  }

  throw new Error('invite_code_generation_failed');
}

const adminInviteCodesRoute: FastifyPluginAsync = async (fastify) => {
  fastify.get('/admin/invite-codes', { preHandler: fastify.requireAdmin }, async () => {
    const inviteCodes = await prisma.inviteCode.findMany({
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { inviteCodes };
  });

  fastify.post('/admin/invite-codes', { preHandler: fastify.requireAdmin }, async (request) => {
    const body = request.body as { count?: number; note?: string };
    const count = Math.min(Math.max(Number(body?.count || 1), 1), 20);
    const note = body?.note?.trim() || null;
    const inviteCodes = [];

    for (let index = 0; index < count; index += 1) {
      inviteCodes.push(await createUniqueInviteCode(note || undefined));
    }

    return {
      inviteCodes: inviteCodes.map((item) => ({
        id: item.id,
        code: item.code,
        note: item.note,
        createdAt: item.createdAt,
      })),
    };
  });
};

export default adminInviteCodesRoute;
