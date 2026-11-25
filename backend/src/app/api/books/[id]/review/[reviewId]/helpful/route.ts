import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { markReviewHelpful } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; reviewId: string } }
) {
  try {
    const result = await markReviewHelpful(
      params.id,
      params.reviewId,
      getAuthToken(request)
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[book review helpful POST]', err);
    return NextResponse.json({ error: 'Could not mark the review as helpful.' }, { status: 500 });
  }
}
