import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { deleteModeratedReview, moderateReview } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { reviewId: string } }
) {
  try {
    const body: unknown = await request.json();
    const input =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)
        : {};
    if (
      typeof input.bookId !== 'string' ||
      !input.bookId
    ) {
      return NextResponse.json({ error: 'Book id is required.' }, { status: 400 });
    }
    const result = await moderateReview(
      input.bookId,
      params.reviewId,
      getAuthToken(request),
      input.decision
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[admin review PATCH]', err);
    return NextResponse.json({ error: 'Could not moderate the review.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { reviewId: string } }
) {
  try {
    const bookId = new URL(request.url).searchParams.get('bookId');
    if (!bookId) {
      return NextResponse.json({ error: 'Book id is required.' }, { status: 400 });
    }
    const result = await deleteModeratedReview(
      bookId,
      params.reviewId,
      getAuthToken(request)
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[admin review DELETE]', err);
    return NextResponse.json({ error: 'Could not delete the review.' }, { status: 500 });
  }
}
