import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { flagReview } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; reviewId: string } }
) {
  try {
    const body: unknown = await request.json();
    const reason =
      typeof body === 'object' && body !== null && 'reason' in body
        ? body.reason
        : undefined;
    const result = await flagReview(
      params.id,
      params.reviewId,
      getAuthToken(request),
      reason
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[book review flag POST]', err);
    return NextResponse.json({ error: 'Could not submit the report.' }, { status: 500 });
  }
}
