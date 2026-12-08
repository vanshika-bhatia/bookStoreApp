import { NextRequest, NextResponse } from 'next/server';
import { findSharedCartForMember, getSharedCartUser, mapSharedCart } from '@/lib/sharedCart';
import { mapBook } from '@/lib/mappers';
import BookModel from '@/models/Book';
import UserModel from '@/models/User';
import { createOrder } from '@/services/orderService';

export async function POST(
  request: NextRequest,
  { params }: { params: { cartId: string } }
) {
  const user = getSharedCartUser(request);
  if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

  try {
    const cart = await findSharedCartForMember(params.cartId, user.userId);
    if (!cart) return NextResponse.json({ error: 'Shared cart not found.' }, { status: 404 });
    if (cart.ownerId.toString() !== user.userId) {
      return NextResponse.json({ error: 'Only the cart owner can checkout.' }, { status: 403 });
    }
    if (cart.items.length === 0) {
      return NextResponse.json({ error: 'The shared cart is empty.' }, { status: 400 });
    }

    const body = await request.json();
    const shippingAddress = typeof body.shippingAddress === 'string'
      ? body.shippingAddress.trim()
      : '';
    if (!shippingAddress) {
      return NextResponse.json({ error: 'A delivery address is required.' }, { status: 400 });
    }

    const owner = await UserModel.findById(user.userId).select('name email');
    if (!owner) return NextResponse.json({ error: 'Cart owner not found.' }, { status: 404 });

    const bookRecords = await BookModel.find({
      id: { $in: cart.items.map((item) => item.bookId) },    //book IDs ki array banata hai:
    });
    const bookById = new Map(bookRecords.map((book) => [book.id, book]));
    const items = [];
    for (const item of cart.items) {
      const book = bookById.get(item.bookId); 
      if (!book) {
        return NextResponse.json({ error: 'A book in this cart is no longer available.' }, { status: 409 });
      }
      if (book.stock < item.quantity) {
        return NextResponse.json({
          error: `Only ${book.stock} ${book.stock === 1 ? 'copy' : 'copies'} of "${book.title}" left in stock.`,
        }, { status: 409 });
      }
      items.push({ book: mapBook(book), quantity: item.quantity });
    }

    const totalAmount = items.reduce((total, item) => total + item.book.price * item.quantity, 0);
    const result = await createOrder(request, {
      customerName: owner.name,
      customerEmail: owner.email,
      shippingAddress,
      items,
      totalAmount,
    });
    if ('error' in result && result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    cart.items = [];
    await cart.save();
    return NextResponse.json({
      success: true,
      order: result.order,
      stockUpdates: result.stockUpdates,
      cart: await mapSharedCart(cart),
    });
  } catch (error) {
    console.error('[shared cart checkout]', error);
    return NextResponse.json({ error: 'Could not checkout the shared cart.' }, { status: 500 });
  }
}
