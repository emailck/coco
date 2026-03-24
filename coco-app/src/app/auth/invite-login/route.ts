import { NextResponse } from 'next/server';
import { BackendError, inviteLogin } from '@/lib/backend';
import { getAuthCookieOptions, AUTH_COOKIE_NAME } from '@/lib/auth-session';

function redirectTo(pathname: string, request: Request) {
  return NextResponse.redirect(new URL(pathname, request.url));
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const inviteCode = String(formData.get('inviteCode') || '').trim();
  const displayName = String(formData.get('displayName') || '').trim();

  if (!inviteCode) {
    return redirectTo('/login?error=invite_code_invalid', request);
  }

  try {
    const result = await inviteLogin({
      inviteCode,
      displayName: displayName || undefined,
    });

    const response = redirectTo('/', request);
    response.cookies.set(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions(request.url));
    return response;
  } catch (error) {
    const code =
      error instanceof BackendError && error.status === 400
        ? 'display_name_required'
        : error instanceof BackendError && error.status === 401
          ? 'invite_code_invalid'
          : 'backend_unavailable';
    return redirectTo(`/login?error=${code}`, request);
  }
}
