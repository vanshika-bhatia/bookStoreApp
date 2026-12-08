import { sharedCartEndpoints } from '@/config/apiEndpoints';
import { apiRequest, JSON_HEADERS } from '@/services/http';
import type { ApiResult } from '@/services/http';
import type { Book, Order } from '@/types';

export interface SharedCartUser {
  id: string;
  name: string;
  email: string;
}

export interface SharedCartItem {
  bookId: string;
  book: Book | null;
  quantity: number;
  addedBy: { id: string; name: string };
}

export interface SharedCart {
  id: string;
  ownerId: string;
  owner: SharedCartUser;
  members: SharedCartUser[];
  items: SharedCartItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SharedCartResponse {
  cart?: SharedCart;
  carts?: SharedCart[];
  order?: Order;
  error?: string;
}

export const sharedCartService = {
  list: (): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.base),

  create: (): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.base, { method: 'POST' }),

  get: (cartId: string): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.cart(cartId)),

  addMember: (cartId: string, email: string): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.members(cartId), {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email }),
    }),

  addBook: (
    cartId: string,
    bookId: string,
    quantity = 1
  ): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.items(cartId), {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ bookId, quantity }),
    }),

  updateQuantity: (
    cartId: string,
    bookId: string,
    quantity: number
  ): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.item(cartId, bookId), {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ quantity }),
    }),

  removeBook: (cartId: string, bookId: string): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.item(cartId, bookId), {
      method: 'DELETE',
    }),

  checkout: (
    cartId: string,
    shippingAddress: string
  ): Promise<ApiResult<SharedCartResponse>> =>
    apiRequest<SharedCartResponse>(sharedCartEndpoints.checkout(cartId), {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ shippingAddress }),
    }),
};
