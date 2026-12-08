
import mongoose from 'mongoose';
import { NextRequest } from 'next/server';
import { getAuthToken } from '@/lib/authCookie';
import { verifyToken, JWTPayload } from '@/lib/jwt';
import connectMongoDB from '@/lib/mongodb';
import SharedCartModel, { ISharedCart } from '@/models/SharedCart';
import UserModel from '@/models/User';
import BookModel from '@/models/Book';
import { mapBook } from '@/lib/mappers';

// Get logged-in user
export function getSharedCartUser(request: NextRequest): JWTPayload | null {
  const token = getAuthToken(request);

  if (!token) return null;

  return verifyToken(token);
}

// Find shared cart
export async function findSharedCartForMember(
  cartId: string,
  userId: string
) {
  await connectMongoDB();

  if (!mongoose.isValidObjectId(cartId)) return null;

  return SharedCartModel.findOne({
    _id: cartId,
    $or: [
      { ownerId: userId },
      { members: userId }
    ]
  });
}

// Convert cart data for frontend
export async function mapSharedCart(cart: ISharedCart) {
  await connectMongoDB();

  const owner = await UserModel.findById(cart.ownerId);
  const members = await UserModel.find({
    _id: { $in: cart.members }
  });

  const items = await Promise.all(
    cart.items.map(async (item) => {
      const book = await BookModel.findOne({ id: item.bookId });
      const addedBy = await UserModel.findById(item.addedBy);

      return {
        bookId: item.bookId,
        book: book ? mapBook(book) : null,
        quantity: item.quantity,
        addedBy: {
          id: item.addedBy.toString(),
          name: addedBy?.name || 'Unknown user'
        }
      };
    })
  );

  return {
    id: cart._id.toString(),
    ownerId: cart.ownerId.toString(),

    owner: {
      id: owner?._id.toString() || '',
      name: owner?.name || 'Unknown user',
      email: owner?.email || ''
    },

    members: members.map((member) => ({
      id: member._id.toString(),
      name: member.name,
      email: member.email
    })),

    items,

    createdAt: cart.createdAt.toISOString(),
    updatedAt: cart.updatedAt.toISOString()
  };
}
