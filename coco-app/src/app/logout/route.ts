import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/auth-session';
import { logoutSession } from '@/lib/backend';

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;

  if (token) {
    try {
      await logoutSession(token);
    } catch {
      // Ignore logout backend failures; the cookie is still cleared locally.
    }
  }

  const response = NextResponse.redirect(new URL('/login', request.url));
  response.cookies.set(AUTH_COOKIE_NAME, '', {
    ...getAuthCookieOptions(request.url),
    maxAge: 0,
  });
  return response;
}
