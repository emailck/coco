import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/db';
import { getUploadsDir } from './upload-storage';
import { hasConfiguredTranscriptionApi } from './transcription';

export type ReadinessCheck = 'database' | 'storage' | 'transcription';
export type ReadinessResult = { ok: true; failed: [] } | { ok: false; failed: ReadinessCheck[] };

export type ReadinessDependencies = {
  checkDatabase: () => Promise<void>;
  checkStorage: () => Promise<void>;
  hasTranscriptionApi: () => boolean;
};

async function checkDatabase() {
  await prisma.$queryRawUnsafe('SELECT 1');
}

export async function checkUploadStorageWritable() {
  const uploadsDir = getUploadsDir();
  await fs.mkdir(uploadsDir, { recursive: true });
  const probePath = path.join(uploadsDir, `.ready-${randomUUID()}`);
  try {
    await fs.writeFile(probePath, '', { flag: 'wx' });
  } finally {
    await fs.rm(probePath, { force: true });
  }
}

const defaultDependencies: ReadinessDependencies = {
  checkDatabase,
  checkStorage: checkUploadStorageWritable,
  hasTranscriptionApi: hasConfiguredTranscriptionApi,
};

export async function evaluateReadiness(dependencies: ReadinessDependencies = defaultDependencies): Promise<ReadinessResult> {
  const failed: ReadinessCheck[] = [];

  try {
    await dependencies.checkDatabase();
  } catch {
    failed.push('database');
  }
  try {
    await dependencies.checkStorage();
  } catch {
    failed.push('storage');
  }
  if (!dependencies.hasTranscriptionApi()) failed.push('transcription');

  return failed.length === 0 ? { ok: true, failed: [] } : { ok: false, failed };
}
