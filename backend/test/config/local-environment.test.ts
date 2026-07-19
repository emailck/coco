import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadLocalEnvironment } from '../../src/config/local-environment';

test('local environment file overrides stale process values for maintenance commands', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coco-env-'));
  const envPath = path.join(tempDir, '.env');
  const previousPath = process.env.DOTENV_CONFIG_PATH;
  const previousValue = process.env.COCO_ENV_OVERRIDE_TEST;
  fs.writeFileSync(envPath, 'COCO_ENV_OVERRIDE_TEST=from-file\n');

  try {
    process.env.DOTENV_CONFIG_PATH = envPath;
    process.env.COCO_ENV_OVERRIDE_TEST = 'stale-process-value';
    const result = loadLocalEnvironment();

    assert.equal(result.error, undefined);
    assert.equal(process.env.COCO_ENV_OVERRIDE_TEST, 'from-file');
  } finally {
    if (previousPath === undefined) delete process.env.DOTENV_CONFIG_PATH;
    else process.env.DOTENV_CONFIG_PATH = previousPath;
    if (previousValue === undefined) delete process.env.COCO_ENV_OVERRIDE_TEST;
    else process.env.COCO_ENV_OVERRIDE_TEST = previousValue;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
