import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { listFlaggedReviews } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const result = await listFlaggedReviews(getAuthToken(request));
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[admin reviews GET]', err);
    return NextResponse.json({ error: 'Could not load flagged reviews.' }, { status: 500 });
  }
}
