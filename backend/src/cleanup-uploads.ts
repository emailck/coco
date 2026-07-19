import { loadLocalEnvironment } from './config/local-environment';

async function main() {
  loadLocalEnvironment();
  const [{ prisma }, { cleanupOrphanUploadsFromDatabase }] = await Promise.all([
    import('./lib/db.js'),
    import('./services/upload-storage.js'),
  ]);

  try {
    const result = await cleanupOrphanUploadsFromDatabase();
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
