import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MAX_AUDIO_UPLOAD_BYTES,
  DEFAULT_MAX_IMAGE_UPLOAD_BYTES,
  UPLOAD_JSON_OVERHEAD_BYTES,
  UploadLimitsConfigError,
  getBase64EncodedLength,
  loadUploadLimitsConfig,
} from '../../src/config/upload-limits';

test('default body limit covers the largest raw upload as Base64 JSON', () => {
  const config = loadUploadLimitsConfig({});
  const expectedMinimum = getBase64EncodedLength(DEFAULT_MAX_AUDIO_UPLOAD_BYTES) + UPLOAD_JSON_OVERHEAD_BYTES;

  assert.equal(config.maxImageUploadBytes, DEFAULT_MAX_IMAGE_UPLOAD_BYTES);
  assert.equal(config.maxAudioUploadBytes, DEFAULT_MAX_AUDIO_UPLOAD_BYTES);
  assert.equal(config.minimumBodyLimitBytes, expectedMinimum);
  assert.equal(config.bodyLimitBytes, expectedMinimum);
});

test('custom raw upload limits determine the required body limit', () => {
  const config = loadUploadLimitsConfig({
    MAX_IMAGE_UPLOAD_BYTES: '30',
    MAX_AUDIO_UPLOAD_BYTES: '9',
    BODY_LIMIT_BYTES: String(getBase64EncodedLength(30) + UPLOAD_JSON_OVERHEAD_BYTES),
  });

  assert.equal(config.minimumBodyLimitBytes, 40 + UPLOAD_JSON_OVERHEAD_BYTES);
  assert.equal(config.bodyLimitBytes, config.minimumBodyLimitBytes);
});

test('explicit body limit below the computed minimum fails with a stable code', () => {
  assert.throws(
    () => loadUploadLimitsConfig({
      MAX_IMAGE_UPLOAD_BYTES: '3',
      MAX_AUDIO_UPLOAD_BYTES: '12',
      BODY_LIMIT_BYTES: '65551',
    }),
    (error: unknown) => {
      assert.ok(error instanceof UploadLimitsConfigError);
      assert.equal(error.code, 'UPLOAD_CONFIG_BODY_LIMIT_TOO_SMALL');
      assert.equal(error.variableName, 'BODY_LIMIT_BYTES');
      assert.match(error.message, /must be at least 65552/);
      return true;
    },
  );
});

for (const [variableName, invalidValue] of [
  ['MAX_IMAGE_UPLOAD_BYTES', '0'],
  ['MAX_AUDIO_UPLOAD_BYTES', '-1'],
  ['BODY_LIMIT_BYTES', '1.5'],
  ['BODY_LIMIT_BYTES', ''],
] as const) {
  test(`${variableName} rejects invalid value ${JSON.stringify(invalidValue)}`, () => {
    assert.throws(
      () => loadUploadLimitsConfig({ [variableName]: invalidValue }),
      (error: unknown) => {
        assert.ok(error instanceof UploadLimitsConfigError);
        assert.equal(error.code, 'UPLOAD_CONFIG_INVALID_VALUE');
        assert.equal(error.variableName, variableName);
        assert.match(error.message, new RegExp(`^${variableName} must be`));
        return true;
      },
    );
  });
}
