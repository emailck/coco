const { PrismaClient } = require('@prisma/client');
const { randomBytes } = require('node:crypto');

const prisma = new PrismaClient();

function generateInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let result = '';

  for (const byte of bytes) {
    result += alphabet[byte % alphabet.length];
  }

  return result;
}

async function createUniqueInviteCode(note) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = generateInviteCode();
    try {
      return await prisma.inviteCode.create({
        data: {
          code,
          note,
        },
      });
    } catch (error) {
      if (error && typeof error === 'object' && error.code === 'P2002') {
        continue;
      }

      throw error;
    }
  }

  throw new Error('invite_code_generation_failed');
}

async function main() {
  const count = Math.min(Math.max(Number(process.argv[2] || '1'), 1), 50);
  const note = process.argv[3]?.trim() || null;
  const results = [];

  for (let index = 0; index < count; index += 1) {
    results.push(await createUniqueInviteCode(note));
  }

  for (const item of results) {
    console.log(`${item.code}${item.note ? `\t${item.note}` : ''}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
