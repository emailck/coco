export const AUTH_COOKIE_NAME = 'coco_auth_token';

export function getAuthCookieOptions(requestUrl?: string) {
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
    sameSite: 'lax' as const,
    path: '/',
    secure,
    maxAge: 60 * 60 * 24 * 30,
  };
}
