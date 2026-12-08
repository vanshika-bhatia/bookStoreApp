import { NextRequest, NextResponse } from 'next/server';
import connectMongoDB from '@/lib/mongodb';
import { getSharedCartUser, mapSharedCart } from '@/lib/sharedCart';
import SharedCartModel from '@/models/SharedCart';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    await connectMongoDB();
    const carts = await SharedCartModel.find({
      $or: [{ ownerId: user.userId }, { members: user.userId }],
    }).sort({ updatedAt: -1 });
    return NextResponse.json({ carts: await Promise.all(carts.map(mapSharedCart)) });
  } catch (error) {
    console.error('[shared carts GET]', error);
    return NextResponse.json({ error: 'Could not load shared carts.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = getSharedCartUser(request);   //identifies user like vanshika
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    await connectMongoDB();
    const cart = await SharedCartModel.create({
      ownerId: user.userId,
      members: [],    //members vala array
      items: [],    //books vala array
    });
    return NextResponse.json({ cart: await mapSharedCart(cart) }, { status: 201 });
  } catch (error) {
    console.error('[shared carts POST]', error);
    return NextResponse.json({ error: 'Could not create a shared cart.' }, { status: 500 });
  }
}
