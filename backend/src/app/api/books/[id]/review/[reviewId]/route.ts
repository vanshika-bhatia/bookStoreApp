import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { deleteReview, editReview } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; reviewId: string } }
) {
  try {
    const body = await request.json();
    const result = await editReview(
      params.id,
      params.reviewId,
      getAuthToken(request),
      body
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[book review PATCH]', err);
    return NextResponse.json({ error: 'Could not update your review.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; reviewId: string } }
) {
  try {
    const result = await deleteReview(params.id, params.reviewId, getAuthToken(request));
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[book review DELETE]', err);
    return NextResponse.json({ error: 'Could not delete your review.' }, { status: 500 });
  }
}
