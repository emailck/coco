const MEBIBYTE = 1024 * 1024;

export const DEFAULT_MAX_IMAGE_UPLOAD_BYTES = 5 * MEBIBYTE;
export const DEFAULT_MAX_AUDIO_UPLOAD_BYTES = 12 * MEBIBYTE;
export const UPLOAD_JSON_OVERHEAD_BYTES = 64 * 1024;

export type UploadLimitsConfigErrorCode =
  | 'UPLOAD_CONFIG_INVALID_VALUE'
  | 'UPLOAD_CONFIG_BODY_LIMIT_TOO_SMALL';

export class UploadLimitsConfigError extends Error {
  constructor(
    public readonly code: UploadLimitsConfigErrorCode,
    message: string,
    public readonly variableName: string,
  ) {
    super(message);
    this.name = 'UploadLimitsConfigError';
  }
}

export type UploadLimitsConfig = {
  maxImageUploadBytes: number;
  maxAudioUploadBytes: number;
  minimumBodyLimitBytes: number;
  bodyLimitBytes: number;
};

type UploadLimitEnvironment = Readonly<Record<string, string | undefined>>;

function parsePositiveInteger(environment: UploadLimitEnvironment, variableName: string, defaultValue: number) {
  const configuredValue = environment[variableName];
  if (configuredValue === undefined) return defaultValue;

  const normalized = configuredValue.trim();
  if (!/^\d+$/.test(normalized)) {
    throw new UploadLimitsConfigError(
      'UPLOAD_CONFIG_INVALID_VALUE',
      `${variableName} must be a positive integer`,
      variableName,
    );
  }

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new UploadLimitsConfigError(
      'UPLOAD_CONFIG_INVALID_VALUE',
      `${variableName} must be a positive safe integer`,
      variableName,
    );
  }

  return parsed;
}

export function getBase64EncodedLength(rawBytes: number) {
  return Math.ceil(rawBytes / 3) * 4;
}

export function calculateMinimumBodyLimitBytes(maxImageUploadBytes: number, maxAudioUploadBytes: number) {
  const maximumRawUploadBytes = Math.max(maxImageUploadBytes, maxAudioUploadBytes);
  const minimumBodyLimitBytes = getBase64EncodedLength(maximumRawUploadBytes) + UPLOAD_JSON_OVERHEAD_BYTES;

  if (!Number.isSafeInteger(minimumBodyLimitBytes)) {
    throw new UploadLimitsConfigError(
      'UPLOAD_CONFIG_INVALID_VALUE',
      'Upload limits are too large to calculate a safe HTTP body limit',
      maxImageUploadBytes >= maxAudioUploadBytes ? 'MAX_IMAGE_UPLOAD_BYTES' : 'MAX_AUDIO_UPLOAD_BYTES',
    );
  }

  return minimumBodyLimitBytes;
}

export function loadUploadLimitsConfig(environment: UploadLimitEnvironment = process.env): UploadLimitsConfig {
  const maxImageUploadBytes = parsePositiveInteger(
    environment,
    'MAX_IMAGE_UPLOAD_BYTES',
    DEFAULT_MAX_IMAGE_UPLOAD_BYTES,
  );
  const maxAudioUploadBytes = parsePositiveInteger(
    environment,
    'MAX_AUDIO_UPLOAD_BYTES',
    DEFAULT_MAX_AUDIO_UPLOAD_BYTES,
  );
  const minimumBodyLimitBytes = calculateMinimumBodyLimitBytes(maxImageUploadBytes, maxAudioUploadBytes);
  const bodyLimitBytes = parsePositiveInteger(environment, 'BODY_LIMIT_BYTES', minimumBodyLimitBytes);

  if (bodyLimitBytes < minimumBodyLimitBytes) {
    throw new UploadLimitsConfigError(
      'UPLOAD_CONFIG_BODY_LIMIT_TOO_SMALL',
      `BODY_LIMIT_BYTES must be at least ${minimumBodyLimitBytes} for the configured upload limits`,
      'BODY_LIMIT_BYTES',
    );
  }

  return {
    maxImageUploadBytes,
    maxAudioUploadBytes,
    minimumBodyLimitBytes,
    bodyLimitBytes,
  };
}
