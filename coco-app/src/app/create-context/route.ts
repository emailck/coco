import { redirect } from 'next/navigation';
import { BackendError, createContext } from '@/lib/backend';

export async function POST(request: Request) {
  const formData = await request.formData();
  const childName = String(formData.get('childName') || '可可').trim() || '可可';
  const text = String(formData.get('text') || '').trim();

  if (!text) {
    redirect('/?error=missing_text');
  }

  let target = '';

  try {
    const created = await createContext({
      childId: childName,
      text,
    });
    target = created.commandApplied
      ? `/result/${created.contextId}?notice=command_updated`
      : `/result/${created.contextId}`;
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    redirect('/?error=create_failed');
  }

  redirect(target);
}
