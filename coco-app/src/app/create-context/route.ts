import { redirect } from 'next/navigation';
import { appendDebugError, appendDebugLog } from '@/lib/debug-log';
import { BackendError, createContext } from '@/lib/backend';

export async function POST(request: Request) {
  appendDebugLog('POST /create-context start');

  const formData = await request.formData();
  appendDebugLog('formData parsed');

  const childName = String(formData.get('childName') || '可可').trim() || '可可';
  const text = String(formData.get('text') || '').trim();
  appendDebugLog(`childName=${childName} textLength=${text.length}`);

  if (!text) {
    appendDebugLog('missing text -> redirect');
    redirect('/?error=missing_text');
  }

  let target = '';

  try {
    appendDebugLog('calling backend createContext');
    const created = await createContext({
      childId: childName,
      text,
    });
    target = created.commandApplied
      ? `/result/${created.contextId}?notice=command_updated`
      : `/result/${created.contextId}`;
    appendDebugLog(`backend createContext ok contextId=${created.contextId}`);
  } catch (error) {
    appendDebugError('POST /create-context fatal:', error);
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    redirect('/?error=create_failed');
  }

  appendDebugLog(`redirecting to ${target}`);
  redirect(target);
}
