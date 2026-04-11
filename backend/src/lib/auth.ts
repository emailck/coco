import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 12;
const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
const ACCOUNT_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{2,30}[a-z0-9])?$/;

function readTtlSeconds(name: string, fallback: number) {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const ACCESS_TOKEN_TTL_SECONDS = readTtlSeconds('AUTH_ACCESS_TOKEN_TTL_SECONDS', DEFAULT_ACCESS_TOKEN_TTL_SECONDS);
export const REFRESH_TOKEN_TTL_SECONDS = readTtlSeconds('AUTH_REFRESH_TOKEN_TTL_SECONDS', DEFAULT_REFRESH_TOKEN_TTL_SECONDS);
export const PASSWORD_MIN_LENGTH = 8;

export type AuthTokenBundle = {
  accessToken: string;
  refreshToken: string;
  accessTokenHash: string;
  refreshTokenHash: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
};

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken() {
  return randomBytes(32).toString('hex');
}

export function issueAuthTokenBundle(now = new Date()): AuthTokenBundle {
  const accessToken = generateSessionToken();
  const refreshToken = generateSessionToken();

  return {
    accessToken,
    refreshToken,
    accessTokenHash: hashToken(accessToken),
    refreshTokenHash: hashToken(refreshToken),
    accessTokenExpiresAt: new Date(now.getTime() + ACCESS_TOKEN_TTL_SECONDS * 1000),
    refreshTokenExpiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  };
}

export function normalizeInviteCode(input: string) {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeAccount(input: string) {
  return input.trim().toLowerCase();
}

export function isValidAccount(account: string) {
  return ACCOUNT_PATTERN.test(account);
}

export function isValidPassword(password: string) {
  return password.length >= PASSWORD_MIN_LENGTH;
}

export function generateInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(8);
  let result = '';

  for (const byte of bytes) {
    result += alphabet[byte % alphabet.length];
  }

  return result;
}

export function extractBearerToken(headerValue: string | undefined) {
  if (!headerValue) {
    return null;
  }

  const match = headerValue.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string | null | undefined) {
  if (!storedHash) {
    return false;
  }

  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) {
    return false;
  }

  const expected = Buffer.from(expectedHex, 'hex');
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
