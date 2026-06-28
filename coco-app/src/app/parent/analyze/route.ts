import { NextResponse } from 'next/server';
import { BackendError, getParentInsights } from '@/lib/backend';

export async function POST() {
  try {
    const data = await getParentInsights({ analyze: true });
    return NextResponse.json(data);
  } catch (error) {
    const status = error instanceof BackendError ? error.status : 500;
    return NextResponse.json({ error: 'parent_analyze_failed' }, { status });
  }
}
