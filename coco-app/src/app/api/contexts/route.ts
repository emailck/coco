import { NextResponse } from 'next/server';
import { BackendError, createContext, listContexts } from '@/lib/backend';

export const dynamic = 'force-dynamic';

function toErrorResponse(error: unknown) {
  if (error instanceof BackendError) {
    return NextResponse.json(
      typeof error.body === 'object' && error.body ? error.body : { error: error.message },
      { status: error.status },
    );
  }

  return NextResponse.json({ error: 'Internal error' }, { status: 500 });
}

export async function GET() {
  try {
    const contexts = await listContexts();
    return NextResponse.json({ contexts });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const childId = String(body?.childId || body?.childName || '可可').trim() || '可可';
    const text = String(body?.text || '').trim();

    if (!text) {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    const created = await createContext({ childId, text });
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
