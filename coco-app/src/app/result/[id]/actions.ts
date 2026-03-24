'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BackendError, addContextToUniverse, appendContextMessage } from '@/lib/backend';

function buildResultUrl(contextId: string, params: Record<string, string>) {
  const search = new URLSearchParams(params);
  const suffix = search.toString();
  return suffix ? `/result/${contextId}?${suffix}` : `/result/${contextId}`;
}

export async function continueContextAction(contextId: string, formData: FormData) {
  const text = String(formData.get('text') || '').trim();

  if (!text) {
    redirect(buildResultUrl(contextId, { error: 'missing_message' }));
  }

  let target = buildResultUrl(contextId, { notice: 'message_added' });

  try {
    const result = await appendContextMessage(contextId, {
      role: 'child',
      type: 'text',
      text,
    });
    target = buildResultUrl(contextId, {
      notice: result.commandApplied ? 'command_updated' : 'message_added',
    });
    revalidatePath(`/result/${contextId}`);
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    target = buildResultUrl(contextId, { error: 'append_failed' });
  }

  redirect(target);
}

export async function addToUniverseAction(contextId: string) {
  let target = buildResultUrl(contextId, { notice: 'universe_added' });

  try {
    const created = await addContextToUniverse(contextId);
    revalidatePath(`/result/${contextId}`);
    target = buildResultUrl(contextId, {
      notice: 'universe_added',
      assetType: created.type,
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    target = buildResultUrl(contextId, { error: 'universe_failed' });
  }

  redirect(target);
}
