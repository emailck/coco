import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/db';

const DEFAULT_ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_PENDING_GRACE_MS = 60 * 60 * 1000;
const MINIMUM_PENDING_GRACE_MS = 5 * 60 * 1000;

function parseNonNegativeInteger(name: string, value: string | undefined, fallback: number) {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${name}_must_be_a_non_negative_integer`);
  }
  return parsed;
}

function safeUploadName(filename: string, fallbackPrefix: string) {
  const ext = path.extname(filename).toLowerCase();
  const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.m4a', '.aac', '.wav', '.mp3', '.txt'].includes(ext) ? ext : '.bin';
  const stem = path.basename(filename, ext).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || fallbackPrefix;
  return `${stem}-${randomUUID()}${safeExt}`;
}

function decodeBase64Upload(contentBase64: string, maxBytes: number) {
  const normalized = contentBase64.trim();
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(normalized)) return null;

  const buffer = Buffer.from(normalized, 'base64');
  if (
    buffer.length === 0 ||
    buffer.length > maxBytes ||
    buffer.toString('base64').replace(/=+$/, '') !== normalized.replace(/[\r\n]/g, '').replace(/=+$/, '')
  ) {
    return null;
  }
  return buffer;
}

export function getUploadsDir() {
  return path.resolve(process.env.UPLOADS_DIR?.trim() || path.join(process.cwd(), 'uploads'));
}

export function getPendingUploadsDir(uploadsDir = getUploadsDir()) {
  return path.join(path.resolve(uploadsDir), '.pending');
}

export function isPathInsideUploadsDir(candidatePath: string, uploadsDir = getUploadsDir()) {
  const root = path.resolve(uploadsDir);
  const candidate = path.resolve(candidatePath);
  const relative = path.relative(root, candidate);
  return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
}

export function saveUploadFile(filename: string, fallbackPrefix: string, contentBase64: string, maxBytes: number) {
  const buffer = decodeBase64Upload(contentBase64, maxBytes);
  if (!buffer) return null;

  const uploadsDir = getUploadsDir();
  const pendingUploadsDir = getPendingUploadsDir(uploadsDir);
  fs.mkdirSync(pendingUploadsDir, { recursive: true });
  const safeName = safeUploadName(filename, fallbackPrefix);
  const savedPath = path.join(pendingUploadsDir, safeName);
  const finalPath = path.join(uploadsDir, safeName);
  fs.writeFileSync(savedPath, buffer, { flag: 'wx' });
  return { safeName, savedPath, finalPath };
}

export function commitUploadFile(upload: { savedPath: string; finalPath: string }) {
  const uploadsDir = getUploadsDir();
  const pendingUploadsDir = getPendingUploadsDir(uploadsDir);
  if (!isPathInsideUploadsDir(upload.savedPath, pendingUploadsDir) || !isPathInsideUploadsDir(upload.finalPath, uploadsDir)) {
    throw new Error('upload_commit_path_outside_storage');
  }

  if (!fs.existsSync(upload.savedPath)) {
    const finalStat = fs.statSync(upload.finalPath);
    if (finalStat.isFile()) return upload.finalPath;
    throw new Error('upload_commit_source_missing');
  }
  fs.renameSync(upload.savedPath, upload.finalPath);
  return upload.finalPath;
}

export function removeUncommittedUpload(savedPath: string) {
  if (!isPathInsideUploadsDir(savedPath)) return false;
  try {
    const stat = fs.lstatSync(savedPath);
    if (!stat.isFile() || stat.isSymbolicLink()) return false;
    fs.unlinkSync(savedPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

export type UploadCleanupResult = {
  scanned: number;
  referenced: number;
  retainedByGrace: number;
  removed: number;
  skipped: number;
  pendingScanned: number;
  pendingRetained: number;
  pendingRemoved: number;
  pendingRecovered: number;
};

export function cleanupOrphanUploads(options: {
  referencedPaths: Iterable<string>;
  uploadsDir?: string;
  graceMs?: number;
  pendingGraceMs?: number;
  nowMs?: number;
}): UploadCleanupResult {
  const uploadsDir = path.resolve(options.uploadsDir || getUploadsDir());
  const graceMs = options.graceMs ?? parseNonNegativeInteger('UPLOAD_ORPHAN_GRACE_MS', process.env.UPLOAD_ORPHAN_GRACE_MS, DEFAULT_ORPHAN_GRACE_MS);
  const pendingGraceMs = options.pendingGraceMs ?? parseNonNegativeInteger('UPLOAD_PENDING_GRACE_MS', process.env.UPLOAD_PENDING_GRACE_MS, DEFAULT_PENDING_GRACE_MS);
  if (pendingGraceMs < MINIMUM_PENDING_GRACE_MS) {
    throw new Error(`UPLOAD_PENDING_GRACE_MS_must_be_at_least_${MINIMUM_PENDING_GRACE_MS}`);
  }
  const nowMs = options.nowMs ?? Date.now();
  const referencedPaths = new Set(Array.from(options.referencedPaths, (item) => path.resolve(item)));
  const result: UploadCleanupResult = {
    scanned: 0,
    referenced: 0,
    retainedByGrace: 0,
    removed: 0,
    skipped: 0,
    pendingScanned: 0,
    pendingRetained: 0,
    pendingRemoved: 0,
    pendingRecovered: 0,
  };

  fs.mkdirSync(uploadsDir, { recursive: true });
  for (const entry of fs.readdirSync(uploadsDir, { withFileTypes: true })) {
    if (entry.name === '.pending') continue;
    const candidate = path.join(uploadsDir, entry.name);
    result.scanned += 1;
    if (!entry.isFile() || entry.isSymbolicLink() || !isPathInsideUploadsDir(candidate, uploadsDir)) {
      result.skipped += 1;
      continue;
    }
    if (referencedPaths.has(path.resolve(candidate))) {
      result.referenced += 1;
      continue;
    }

    const stat = fs.statSync(candidate);
    if (nowMs - stat.mtimeMs < graceMs) {
      result.retainedByGrace += 1;
      continue;
    }
    fs.unlinkSync(candidate);
    result.removed += 1;
  }

  const pendingUploadsDir = getPendingUploadsDir(uploadsDir);
  fs.mkdirSync(pendingUploadsDir, { recursive: true });
  for (const entry of fs.readdirSync(pendingUploadsDir, { withFileTypes: true })) {
    const pendingPath = path.join(pendingUploadsDir, entry.name);
    result.pendingScanned += 1;
    if (!entry.isFile() || entry.isSymbolicLink() || !isPathInsideUploadsDir(pendingPath, pendingUploadsDir)) {
      result.skipped += 1;
      continue;
    }

    const finalPath = path.join(uploadsDir, entry.name);
    if (referencedPaths.has(path.resolve(finalPath))) {
      if (fs.existsSync(finalPath)) fs.unlinkSync(pendingPath);
      else fs.renameSync(pendingPath, finalPath);
      result.pendingRecovered += 1;
      continue;
    }

    const stat = fs.statSync(pendingPath);
    if (nowMs - stat.mtimeMs < pendingGraceMs) {
      result.pendingRetained += 1;
      continue;
    }
    fs.unlinkSync(pendingPath);
    result.pendingRemoved += 1;
  }
  return result;
}

export async function cleanupOrphanUploadsFromDatabase() {
  const messages = await prisma.message.findMany({
    where: { mediaUrl: { not: null } },
    select: { mediaUrl: true },
  });
  return cleanupOrphanUploads({
    referencedPaths: messages.flatMap((message) => message.mediaUrl ? [message.mediaUrl] : []),
  });
}

export function getUploadCleanupIntervalMs() {
  return parseNonNegativeInteger('UPLOAD_CLEANUP_INTERVAL_MS', process.env.UPLOAD_CLEANUP_INTERVAL_MS, DEFAULT_CLEANUP_INTERVAL_MS);
}

export function startUploadCleanupScheduler(log: { info: (value: unknown, message?: string) => void; error: (value: unknown, message?: string) => void }) {
  const intervalMs = getUploadCleanupIntervalMs();
  if (intervalMs === 0) return () => undefined;

  const run = async () => {
    try {
      const result = await cleanupOrphanUploadsFromDatabase();
      log.info(result, 'upload orphan cleanup completed');
    } catch (error) {
      log.error({ err: error }, 'upload orphan cleanup failed');
    }
  };

  void run();
  const timer = setInterval(() => void run(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
