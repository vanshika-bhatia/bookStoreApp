import { NextRequest, NextResponse } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { addReview, getBookReviews } from '@/services/reviewService';

export const dynamic = 'force-dynamic';

//fetch reviews
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const result = await getBookReviews(
      params.id,
      Number(searchParams.get('page')) || 1,
      Number(searchParams.get('limit')) || 5,
      getAuthToken(request)
    );
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error('[book reviews GET]', err);
    return NextResponse.json({ error: 'Could not load reviews.' }, { status: 500 });
  }
}

//to add  reviews
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const result = await addReview(params.id, getAuthToken(request), body);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { success: true, book: result.book, review: result.review },
      { status: 201 }
    );
  } catch (err) {
    console.error('[book review POST]', err);
    return NextResponse.json({ error: 'Could not save your review.' }, { status: 500 });
  }
}
