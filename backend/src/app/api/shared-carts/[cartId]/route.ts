import { NextRequest, NextResponse } from 'next/server';
import { findSharedCartForMember, getSharedCartUser, mapSharedCart } from '@/lib/sharedCart';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { cartId: string } }
) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const cart = await findSharedCartForMember(params.cartId, user.userId);
    if (!cart) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });
    return NextResponse.json({ cart: await mapSharedCart(cart) });
  } catch (error) {
    console.error('[shared cart GET]', error);
    return NextResponse.json({ error: 'Could not load the shared cart.' }, { status: 500 });
  }
}
