import { NextRequest, NextResponse } from 'next/server';
import { findSharedCartForMember, getSharedCartUser, mapSharedCart } from '@/lib/sharedCart';
import BookModel from '@/models/Book';
import SharedCartModel from '@/models/SharedCart';

export async function PATCH(
  request: NextRequest,
  { params }: { params: { cartId: string; bookId: string } }
) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const cart = await findSharedCartForMember(params.cartId, user.userId);
    if (!cart) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });

    const body = await request.json();
    const quantity = Number(body.quantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      return NextResponse.json({ error: 'Quantity must be a positive whole number.' }, { status: 400 });
    }

    const book = await BookModel.findOne({ id: params.bookId });
    if (!book) return NextResponse.json({ error: 'Book not found.' }, { status: 404 });
    if (quantity > book.stock) {
      return NextResponse.json({ error: `Only ${book.stock} copies are currently in stock.` }, { status: 409 });
    }

    const updated = await SharedCartModel.findOneAndUpdate(
      {
        _id: cart._id,
        $or: [{ ownerId: user.userId }, { members: user.userId }],
        'items.bookId': params.bookId,
      },
      { $set: { 'items.$.quantity': quantity } },
      { new: true }
    );
    if (!updated) return NextResponse.json({ error: 'Book is not in this shared cart.' }, { status: 404 });
    return NextResponse.json({ cart: await mapSharedCart(updated) });
  } catch (error) {
    console.error('[shared cart update quantity]', error);
    return NextResponse.json({ error: 'Could not update the book quantity.' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { cartId: string; bookId: string } }
) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const cart = await findSharedCartForMember(params.cartId, user.userId);
    if (!cart) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });
    if (!cart.items.some((item) => item.bookId === params.bookId)) {
      return NextResponse.json({ error: 'Book is not in this shared cart.' }, { status: 404 });
    }

    const updated = await SharedCartModel.findOneAndUpdate(
      {
        _id: cart._id,
        $or: [{ ownerId: user.userId }, { members: user.userId }],
      },
      { $pull: { items: { bookId: params.bookId } } },
      { new: true }
    );
    if (!updated) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });
    return NextResponse.json({ cart: await mapSharedCart(updated) });
  } catch (error) {
    console.error('[shared cart remove book]', error);
    return NextResponse.json({ error: 'Could not remove that book.' }, { status: 500 });
  }
}
