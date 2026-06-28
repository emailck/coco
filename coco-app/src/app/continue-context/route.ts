import { redirect } from 'next/navigation';
import { BackendError, appendContextMessage } from '@/lib/backend';

function buildHomeContextUrl(contextId: string, params: Record<string, string>) {
  const search = new URLSearchParams({ contextId, ...params });
  return `/?${search.toString()}`;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const contextId = String(formData.get('contextId') || '').trim();
  const text = String(formData.get('text') || '').trim();

  if (!contextId) {
    redirect('/?error=context_not_found');
  }

  if (!text) {
    redirect(buildHomeContextUrl(contextId, { error: 'missing_text' }));
  }

  try {
    await appendContextMessage(contextId, {
      role: 'child',
      type: 'text',
      text,
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    redirect(buildHomeContextUrl(contextId, { error: 'append_failed' }));
  }

  redirect(buildHomeContextUrl(contextId, { notice: 'message_added' }));
}