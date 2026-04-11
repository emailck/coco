import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { BackendError, refreshAuthTokens } from '@/lib/backend';
import {
  AUTH_ACCESS_COOKIE_NAME,
  AUTH_REFRESH_COOKIE_NAME,
  getAuthCookieOptions,
  getCookieMaxAgeFromExpiry,
} from '@/lib/auth-session';

function getReturnTo(request: Request) {
  const url = new URL(request.url);
  const returnTo = url.searchParams.get('returnTo') || '/';
  return returnTo.startsWith('/') ? returnTo : '/';
}

function clearAuthCookies(response: NextResponse, requestUrl: string) {
  response.cookies.set(AUTH_ACCESS_COOKIE_NAME, '', {
    ...getAuthCookieOptions(requestUrl, 0),
    maxAge: 0,
  });
  response.cookies.set(AUTH_REFRESH_COOKIE_NAME, '', {
    ...getAuthCookieOptions(requestUrl, 0),
    maxAge: 0,
  });
}

export async function GET(request: Request) {
  const returnTo = getReturnTo(request);
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(AUTH_REFRESH_COOKIE_NAME)?.value;

  if (!refreshToken) {
    return NextResponse.redirect(new URL('/login?error=session_expired', request.url));
  }

  try {
    const result = await refreshAuthTokens(refreshToken);
    const response = NextResponse.redirect(new URL(returnTo, request.url));
    response.cookies.set(
      AUTH_ACCESS_COOKIE_NAME,
      result.accessToken,
      getAuthCookieOptions(request.url, getCookieMaxAgeFromExpiry(result.accessTokenExpiresAt)),
    );
    response.cookies.set(
      AUTH_REFRESH_COOKIE_NAME,
      result.refreshToken,
      getAuthCookieOptions(request.url, getCookieMaxAgeFromExpiry(result.refreshTokenExpiresAt)),
    );
    return response;
  } catch (error) {
    const code =
      error instanceof BackendError && error.status === 401
        ? 'session_expired'
        : 'backend_unavailable';
    const response = NextResponse.redirect(new URL(`/login?error=${code}`, request.url));
    clearAuthCookies(response, request.url);
    return response;
  }
}
