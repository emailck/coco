import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BackendError, toggleGeneratedItemLike } from '@/lib/backend';

function safeReturnTo(value: string) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const generatedItemId = String(formData.get('generatedItemId') || '').trim();
  const liked = String(formData.get('liked') || 'true') !== 'false';
  const returnTo = safeReturnTo(String(formData.get('returnTo') || '/'));

  if (!generatedItemId) {
    redirect(returnTo);
  }

  try {
    await toggleGeneratedItemLike(generatedItemId, liked);
    revalidatePath('/');
    revalidatePath('/likes');
    revalidatePath(returnTo.split('?')[0] || '/');
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
  }

  redirect(returnTo);
}
