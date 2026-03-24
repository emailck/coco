import { NextResponse } from 'next/server';
import { BackendError, getContextDetail } from '@/lib/backend';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const detail = await getContextDetail(id);
    return NextResponse.json(detail);
  } catch (error) {
    if (error instanceof BackendError) {
      return NextResponse.json(
        typeof error.body === 'object' && error.body ? error.body : { error: error.message },
        { status: error.status },
      );
    }

    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
