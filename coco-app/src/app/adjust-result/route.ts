import { redirect } from 'next/navigation';
import { BackendError, reviseContextResult } from '@/lib/backend';

function buildResultUrl(contextId: string, params: Record<string, string>) {
  const search = new URLSearchParams(params);
  const suffix = search.toString();
  return suffix ? `/result/${contextId}?${suffix}` : `/result/${contextId}`;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const contextId = String(formData.get('contextId') || '').trim();
  const instruction = String(formData.get('instruction') || '').trim();

  if (!contextId) {
    redirect('/?error=adjust_failed');
  }

  if (!instruction) {
    redirect(buildResultUrl(contextId, { error: 'missing_adjustment' }));
  }

  try {
    await reviseContextResult(contextId, instruction);
    redirect(buildResultUrl(contextId, { notice: 'result_adjusted' }));
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }

    redirect(buildResultUrl(contextId, { error: 'adjust_failed' }));
  }
}
