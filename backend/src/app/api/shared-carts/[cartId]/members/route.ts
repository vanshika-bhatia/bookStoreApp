
import { NextRequest, NextResponse } from 'next/server';
import SharedCartModel from '@/models/SharedCart';
import UserModel from '@/models/User';
import { getSharedCartUser, mapSharedCart } from '@/lib/sharedCart';

export async function POST(
  request: NextRequest,
  { params }: { params: { cartId: string } }
) {
  try {
    // 1. Check login
    const user = getSharedCartUser(request);   // FINDS OWNER

    if (!user) {
      return NextResponse.json({ error: 'Please login first' }, { status: 401 });
    }

    // 2. Find cart that if cart exist or not 
    const cart = await SharedCartModel.findById(params.cartId);  //FINDS OWNER CART

    if (!cart) {
      return NextResponse.json({ error: 'Cart not found' }, { status: 404 });
    }

    // 3. Only owner can add members
    if (cart.ownerId.toString() !== user.userId) {
      return NextResponse.json({ error: 'Only owner can add members' }, { status: 403 });
    }

    // 4. Get email from frontend
    const { email } = await request.json();

    // 5. Find user by email
    const member = await UserModel.findOne({ email: email.toLowerCase().trim() });

    if (!member) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // 6. Add user to cart
    await SharedCartModel.findByIdAndUpdate(
      params.cartId,
      { $addToSet: { members: member._id } }
    );

    // 7. Send updated cart
    const updatedCart = await SharedCartModel.findById(params.cartId);

    return NextResponse.json({
      cart: await mapSharedCart(updatedCart!)   // prepare the updated response
    });

  } catch {
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
