import { NextResponse } from 'next/server';
import { BackendError, loginWithPassword } from '@/lib/backend';
import {
  AUTH_ACCESS_COOKIE_NAME,
  AUTH_REFRESH_COOKIE_NAME,
  getAuthCookieOptions,
  getCookieMaxAgeFromExpiry,
} from '@/lib/auth-session';

function isJsonRequest(request: Request) {
  return request.headers.get('x-coco-response-type') === 'json';
}

function redirectTo(pathname: string, request: Request) {
  return NextResponse.redirect(new URL(pathname, request.url));
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const account = String(formData.get('account') || '').trim();
  const password = String(formData.get('password') || '');

  try {
    const result = await loginWithPassword({
      account,
      password,
    });

    const response = redirectTo('/', request);
    const accessCookieOptions = getAuthCookieOptions(request.url, getCookieMaxAgeFromExpiry(result.accessTokenExpiresAt));
    const refreshCookieOptions = getAuthCookieOptions(request.url, getCookieMaxAgeFromExpiry(result.refreshTokenExpiresAt));
    response.cookies.set(AUTH_ACCESS_COOKIE_NAME, result.accessToken, accessCookieOptions);
    response.cookies.set(AUTH_REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
    if (isJsonRequest(request)) {
      const jsonResponse = NextResponse.json({ ok: true, redirectTo: '/' });
      jsonResponse.cookies.set(AUTH_ACCESS_COOKIE_NAME, result.accessToken, accessCookieOptions);
      jsonResponse.cookies.set(AUTH_REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
      return jsonResponse;
    }
    return response;
  } catch (error) {
    const code =
      error instanceof BackendError && typeof error.body === 'object' && error.body && 'error' in error.body
        ? String((error.body as { error?: string }).error || 'backend_unavailable')
        : 'backend_unavailable';
    if (isJsonRequest(request)) {
      return NextResponse.json({ error: code }, { status: 400 });
    }
    return redirectTo(`/login?error=${encodeURIComponent(code)}`, request);
  }
}
