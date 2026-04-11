import { NextResponse } from 'next/server';
import { BackendError, registerWithInvite } from '@/lib/backend';

function isJsonRequest(request: Request) {
  return request.headers.get('x-coco-response-type') === 'json';
}

function redirectTo(pathname: string, request: Request) {
  return NextResponse.redirect(new URL(pathname, request.url));
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const inviteCode = String(formData.get('inviteCode') || '').trim();
  const account = String(formData.get('account') || '').trim();
  const password = String(formData.get('password') || '');
  const displayName = String(formData.get('displayName') || '').trim() || account || `coco-${inviteCode || 'user'}`;

  try {
    await registerWithInvite({
      inviteCode,
      displayName,
      account,
      password,
    });
    const redirectToPath = `/login?registered=1&account=${encodeURIComponent(account)}`;
    if (isJsonRequest(request)) {
      return NextResponse.json({ ok: true, redirectTo: redirectToPath });
    }
    return redirectTo(redirectToPath, request);
  } catch (error) {
    const code =
      error instanceof BackendError && typeof error.body === 'object' && error.body && 'error' in error.body
        ? String((error.body as { error?: string }).error || 'backend_unavailable')
        : 'backend_unavailable';
    if (isJsonRequest(request)) {
      return NextResponse.json({ error: code }, { status: 400 });
    }
    return redirectTo(`/register?error=${encodeURIComponent(code)}`, request);
  }
}
