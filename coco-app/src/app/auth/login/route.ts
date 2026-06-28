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

function sanitizeRedirectTo(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

function getRequestOrigin(request: Request) {
  const fallback = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || fallback.host;
  const protocol = request.headers.get('x-forwarded-proto') || fallback.protocol.replace(/:$/, '') || 'http';
  return `${protocol}://${host}`;
}

function redirectTo(pathname: string, request: Request) {
  return NextResponse.redirect(new URL(pathname, getRequestOrigin(request)));
}

function setAuthCookies(response: NextResponse, result: Awaited<ReturnType<typeof loginWithPassword>>, requestUrl: string) {
  const accessCookieOptions = getAuthCookieOptions(requestUrl, getCookieMaxAgeFromExpiry(result.accessTokenExpiresAt));
  const refreshCookieOptions = getAuthCookieOptions(requestUrl, getCookieMaxAgeFromExpiry(result.refreshTokenExpiresAt));
  response.cookies.set(AUTH_ACCESS_COOKIE_NAME, result.accessToken, accessCookieOptions);
  response.cookies.set(AUTH_REFRESH_COOKIE_NAME, result.refreshToken, refreshCookieOptions);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const account = String(url.searchParams.get('account') || '').trim();
  const password = String(url.searchParams.get('password') || '');
  const redirectPath = sanitizeRedirectTo(url.searchParams.get('redirectTo'));

  try {
    const result = await loginWithPassword({ account, password });
    const response = redirectTo(redirectPath, request);
    setAuthCookies(response, result, request.url);
    return response;
  } catch (error) {
    const code =
      error instanceof BackendError && typeof error.body === 'object' && error.body && 'error' in error.body
        ? String((error.body as { error?: string }).error || 'backend_unavailable')
        : 'backend_unavailable';
    const loginUrl = new URL('/login', getRequestOrigin(request));
    loginUrl.searchParams.set('error', code);
    if (account) loginUrl.searchParams.set('account', account);
    return NextResponse.redirect(loginUrl);
  }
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
    setAuthCookies(response, result, request.url);
    if (isJsonRequest(request)) {
      const jsonResponse = NextResponse.json({ ok: true, redirectTo: '/' });
      setAuthCookies(jsonResponse, result, request.url);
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
