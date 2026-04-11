import { redirect } from 'next/navigation';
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
  const formData = await request.formData();
  const childName = String(formData.get('childName') || '可可').trim() || '可可';
  const contextId = String(formData.get('contextId') || '').trim();
  const intent = String(formData.get('intent') || 'continue').trim() === 'adjust' ? 'adjust' : 'continue';
  const audio = formData.get('audio');

  const failTarget = contextId ? buildResultUrl(contextId, { error: 'audio_failed' }) : '/?error=audio_failed';
  const missingTarget = contextId ? buildResultUrl(contextId, { error: 'missing_audio' }) : '/?error=missing_audio';

  if (!(audio instanceof File) || audio.size === 0) {
    redirect(missingTarget);
  }

  let target = '';

  try {
    const buffer = Buffer.from(await audio.arrayBuffer());
    const created = await uploadAudio({
      filename: audio.name || `audio-${Date.now()}.bin`,
      contentBase64: buffer.toString('base64'),
      childId: childName,
      contextId: contextId || undefined,
      role: 'child',
      intent,
    });

    target = buildResultUrl(created.contextId, {
      notice: intent === 'adjust' ? 'audio_adjusted' : 'audio_added',
      transcriptionStatus: created.transcriptionStatus,
      transcriptionProvider: created.transcriptionProvider,
      storyStatus: created.storyStatus,
      storyProvider: created.storyProvider,
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    redirect(failTarget);
  }

  redirect(target);
}
