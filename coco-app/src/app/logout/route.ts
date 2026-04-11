import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  AUTH_ACCESS_COOKIE_NAME,
  AUTH_REFRESH_COOKIE_NAME,
  getAuthCookieOptions,
} from '@/lib/auth-session';
import { logoutSession } from '@/lib/backend';

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(AUTH_ACCESS_COOKIE_NAME)?.value;
  const refreshToken = cookieStore.get(AUTH_REFRESH_COOKIE_NAME)?.value;

  if (accessToken || refreshToken) {
    try {
      await logoutSession(accessToken, refreshToken);
    } catch {
      // Ignore logout backend failures; the cookie is still cleared locally.
    }
  }

  const response = NextResponse.redirect(new URL('/login', request.url));
  response.cookies.set(AUTH_ACCESS_COOKIE_NAME, '', {
    ...getAuthCookieOptions(request.url, 0),
    maxAge: 0,
  });
  response.cookies.set(AUTH_REFRESH_COOKIE_NAME, '', {
    ...getAuthCookieOptions(request.url),
    maxAge: 0,
  });
  return response;
}
