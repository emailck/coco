import { redirect } from 'next/navigation';
import { appendDebugError, appendDebugLog } from '@/lib/debug-log';
import { BackendError, uploadAudio } from '@/lib/backend';

function buildResultUrl(contextId: string, params: Record<string, string | null | undefined>) {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value) {
      search.set(key, value);
    }
  }

  const suffix = search.toString();
  return suffix ? `/result/${contextId}?${suffix}` : `/result/${contextId}`;
}

export async function POST(request: Request) {
  appendDebugLog('POST /upload-audio start');

  const formData = await request.formData();
  const childName = String(formData.get('childName') || '可可').trim() || '可可';
  const contextId = String(formData.get('contextId') || '').trim();
  const intent = String(formData.get('intent') || 'continue').trim() === 'adjust' ? 'adjust' : 'continue';
  const audio = formData.get('audio');

  appendDebugLog(`POST /upload-audio parsed childName=${childName} contextId=${contextId || 'new'} intent=${intent}`);

  const failTarget = contextId ? buildResultUrl(contextId, { error: 'audio_failed' }) : '/?error=audio_failed';
  const missingTarget = contextId ? buildResultUrl(contextId, { error: 'missing_audio' }) : '/?error=missing_audio';

  if (!(audio instanceof File) || audio.size === 0) {
    appendDebugLog('POST /upload-audio missing audio -> redirect');
    redirect(missingTarget);
  }

  let target = '';

  try {
    appendDebugLog(`POST /upload-audio reading file name=${audio.name} size=${audio.size}`);
    const buffer = Buffer.from(await audio.arrayBuffer());
    const created = await uploadAudio({
      filename: audio.name || `audio-${Date.now()}.bin`,
      contentBase64: buffer.toString('base64'),
      childId: childName,
      contextId: contextId || undefined,
      role: 'child',
      intent,
    });

    appendDebugLog(
      `POST /upload-audio ok contextId=${created.contextId} transcriptionStatus=${created.transcriptionStatus} storyStatus=${created.storyStatus}`,
    );

    target = buildResultUrl(created.contextId, {
      notice: intent === 'adjust' ? 'audio_adjusted' : 'audio_added',
      transcriptionStatus: created.transcriptionStatus,
      transcriptionProvider: created.transcriptionProvider,
      storyStatus: created.storyStatus,
      storyProvider: created.storyProvider,
    });
  } catch (error) {
    appendDebugError('POST /upload-audio fatal:', error);
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    redirect(failTarget);
  }

  redirect(target);
}
