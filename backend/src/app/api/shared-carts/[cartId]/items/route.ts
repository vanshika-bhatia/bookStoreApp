import { NextRequest, NextResponse } from 'next/server';
import { getSharedCartUser, findSharedCartForMember, mapSharedCart } from '@/lib/sharedCart';
import BookModel from '@/models/Book';
import { Types } from 'mongoose';
import SharedCartModel from '@/models/SharedCart';

export async function POST(
  request: NextRequest,
  { params }: { params: { cartId: string } }
) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const cart = await findSharedCartForMember(params.cartId, user.userId);
    if (!cart) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });

    const body = await request.json();
    const bookId = typeof body.bookId === 'string' ? body.bookId.trim() : '';
    const quantity = Number(body.quantity ?? 1);
    if (!bookId || !Number.isSafeInteger(quantity) || quantity < 1) {
      return NextResponse.json({ error: 'A valid book and positive quantity are required.' }, { status: 400 });
    }

    const book = await BookModel.findOne({ id: bookId });
    if (!book) return NextResponse.json({ error: 'Book not found.' }, { status: 404 });
    if (quantity > book.stock) {
      return NextResponse.json({ error: `Only ${book.stock} copies are currently in stock.` }, { status: 409 });
    }

    const accessFilter = {
      _id: cart._id,
      $or: [{ ownerId: user.userId }, { members: user.userId }],
    };
    const updatedExisting = await SharedCartModel.findOneAndUpdate(
      {
        ...accessFilter,
        items: {
          $elemMatch: {
            bookId,
            quantity: { $lte: book.stock - quantity },
          },
        },
      },
      { $inc: { 'items.$.quantity': quantity } },
      { new: true }
    );
    if (updatedExisting) {
      return NextResponse.json({ cart: await mapSharedCart(updatedExisting) });
    }

    const added = await SharedCartModel.findOneAndUpdate(
      { ...accessFilter, 'items.bookId': { $ne: bookId } },
      {
        $push: {
          items: {
            bookId,
            quantity,
            addedBy: new Types.ObjectId(user.userId),
          },
        },
      },
      { new: true }
    );
    if (added) return NextResponse.json({ cart: await mapSharedCart(added) });

    const currentCart = await SharedCartModel.findOne({
      ...accessFilter,
      'items.bookId': bookId,
    });
    const currentItem = currentCart?.items.find((entry) => entry.bookId === bookId);
    if (
      currentCart &&
      currentItem &&
      currentItem.quantity + quantity <= book.stock
    ) {
      const retriedUpdate = await SharedCartModel.findOneAndUpdate(
        {
          ...accessFilter,
          items: {
            $elemMatch: {
              bookId,
              //less than or equal to
              quantity: { $lte: book.stock - quantity },
            },
          },
        },
         //increase  the quantity of matching book
         //$ refres to  array elemnt that match the query 
        { $inc: { 'items.$.quantity': quantity } },
        { new: true }   // return the updated documnet instead of old 
      );
      if (retriedUpdate) {
        return NextResponse.json({ cart: await mapSharedCart(retriedUpdate) });
      }
    }
    return NextResponse.json({ error: `Only ${book.stock} copies are currently in stock.` }, { status: 409 });
  } catch (error) {
    console.error('[shared cart add book]', error);
    return NextResponse.json({ error: 'Could not add that book.' }, { status: 500 });
  }
}
