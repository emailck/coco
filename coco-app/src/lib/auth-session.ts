export const AUTH_ACCESS_COOKIE_NAME = 'coco_access_token';
export const AUTH_REFRESH_COOKIE_NAME = 'coco_refresh_token';

export function getAuthCookieOptions(requestUrl?: string, maxAge = 60 * 60 * 24 * 30) {
  const explicitSecure = process.env.COCO_AUTH_COOKIE_SECURE?.trim();
  const secure =
    explicitSecure === 'true'
      ? true
      : explicitSecure === 'false'
        ? false
        : requestUrl
          ? new URL(requestUrl).protocol === 'https:'
          : false;

  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    path: '/',
    secure,
    maxAge,
  };
}

export function getCookieMaxAgeFromExpiry(isoTimestamp: string) {
  const expiry = Date.parse(isoTimestamp);
  if (Number.isNaN(expiry)) {
    return 0;
  }

  return Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
}
