import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkUploadStorageWritable,
} from '../../src/services/readiness';
import {
  cleanupOrphanUploads,
  commitUploadFile,
  removeUncommittedUpload,
  saveUploadFile,
} from '../../src/services/upload-storage';

async function withTempUploads(run: (uploadsDir: string) => Promise<void> | void) {
  const previous = process.env.UPLOADS_DIR;
  const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-uploads-'));
  process.env.UPLOADS_DIR = uploadsDir;
  try {
    await run(uploadsDir);
  } finally {
    if (previous === undefined) delete process.env.UPLOADS_DIR;
    else process.env.UPLOADS_DIR = previous;
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  }
}

test('cleanup removes only old unreferenced regular files', async () => {
  await withTempUploads(async (uploadsDir) => {
    const nowMs = Date.now();
    const referenced = path.join(uploadsDir, 'referenced.m4a');
    const orphan = path.join(uploadsDir, 'orphan.m4a');
    const recent = path.join(uploadsDir, 'recent.m4a');
    fs.writeFileSync(referenced, 'referenced');
    fs.writeFileSync(orphan, 'orphan');
    fs.writeFileSync(recent, 'recent');
    fs.mkdirSync(path.join(uploadsDir, 'nested'));
    const old = new Date(nowMs - 10_000);
    fs.utimesSync(referenced, old, old);
    fs.utimesSync(orphan, old, old);

    const result = cleanupOrphanUploads({
      referencedPaths: [referenced],
      uploadsDir,
      graceMs: 1_000,
      nowMs,
    });

    assert.equal(fs.existsSync(referenced), true);
    assert.equal(fs.existsSync(orphan), false);
    assert.equal(fs.existsSync(recent), true);
    assert.deepEqual(result, {
      scanned: 4,
      referenced: 1,
      retainedByGrace: 1,
      removed: 1,
      skipped: 1,
      pendingScanned: 0,
      pendingRetained: 0,
      pendingRemoved: 0,
      pendingRecovered: 0,
    });
  });
});

test('cleanup never applies the ordinary orphan grace to an active pending upload', async () => {
  await withTempUploads(async (uploadsDir) => {
    const saved = saveUploadFile('active.m4a', 'audio', Buffer.from('audio').toString('base64'), 1024);
    assert.ok(saved);

    const result = cleanupOrphanUploads({
      referencedPaths: [],
      uploadsDir,
      graceMs: 0,
      pendingGraceMs: 5 * 60 * 1000,
      nowMs: Date.now(),
    });

    assert.equal(fs.existsSync(saved.savedPath), true);
    assert.equal(fs.existsSync(saved.finalPath), false);
    assert.equal(result.pendingRetained, 1);
    assert.equal(result.removed, 0);
  });
});

test('cleanup recovers a pending upload already referenced by the database', async () => {
  await withTempUploads(async (uploadsDir) => {
    const saved = saveUploadFile('recover.m4a', 'audio', Buffer.from('audio').toString('base64'), 1024);
    assert.ok(saved);

    const result = cleanupOrphanUploads({
      referencedPaths: [saved.finalPath],
      uploadsDir,
      graceMs: 0,
      pendingGraceMs: 5 * 60 * 1000,
    });

    assert.equal(fs.existsSync(saved.savedPath), false);
    assert.equal(fs.existsSync(saved.finalPath), true);
    assert.equal(result.pendingRecovered, 1);
    assert.equal(commitUploadFile(saved), saved.finalPath);
  });
});

test('cleanup rejects a pending grace shorter than five minutes', async () => {
  await withTempUploads((uploadsDir) => {
    assert.throws(
      () => cleanupOrphanUploads({ referencedPaths: [], uploadsDir, pendingGraceMs: 299_999 }),
      /UPLOAD_PENDING_GRACE_MS_must_be_at_least_300000/,
    );
  });
});

test('uncommitted upload removal is constrained to the upload root', async () => {
  await withTempUploads(async (uploadsDir) => {
    const saved = saveUploadFile('idea.m4a', 'audio', Buffer.from('audio').toString('base64'), 1024);
    assert.ok(saved);
    assert.equal(removeUncommittedUpload(saved.savedPath), true);
    assert.equal(fs.existsSync(saved.savedPath), false);

    const outside = path.join(path.dirname(uploadsDir), 'outside-upload.txt');
    fs.writeFileSync(outside, 'keep');
    try {
      assert.equal(removeUncommittedUpload(outside), false);
      assert.equal(fs.existsSync(outside), true);
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });
});

test('readiness storage probe creates a writable directory without leaving probe files', async () => {
  await withTempUploads(async (uploadsDir) => {
    await checkUploadStorageWritable();
    assert.deepEqual(fs.readdirSync(uploadsDir), []);
  });
});
