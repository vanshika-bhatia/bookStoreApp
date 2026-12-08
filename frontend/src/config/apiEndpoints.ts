const API_ROOT = '/api';

type QueryValue = string | number | undefined | null;

// Adds query parameters only when they have values.
function withQuery(
  path: string,
  params: Record<string, QueryValue>
): string {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  });

  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

// Authentication
const AUTH_ROOT = `${API_ROOT}/auth`;

export const authEndpoints = {
  login: `${AUTH_ROOT}/login`,
  signup: `${AUTH_ROOT}/signup`,
  verifyEmail: `${AUTH_ROOT}/verify-email`,
  resendCode: `${AUTH_ROOT}/resend-code`,
  forgotPassword: `${AUTH_ROOT}/forgot-password`,
  resetPassword: `${AUTH_ROOT}/reset-password`,
  logout: `${AUTH_ROOT}/logout`,
  inbox: `${AUTH_ROOT}/inbox`,
  oauthStatus: `${AUTH_ROOT}/oauth-status`,
  oauthBridge: (next = '/') =>
    withQuery(`${AUTH_ROOT}/oauth-bridge`, { next }),
  googleSignIn: (next = '/') =>
    withQuery(`${AUTH_ROOT}/social/google`, { next }),
  seed: `${AUTH_ROOT}/seed`,
} as const;

// User Profile
export const userEndpoints = {
  profile: `${AUTH_ROOT}/profile`,
} as const;

// Books
const BOOKS_ROOT = `${API_ROOT}/books`;

export interface BookListQuery {
  search?: string;
  isbn?: string;
  id?: string;
  genre?: string;
  sort?: string;
  page?: number;
  limit?: number;
}

export const bookEndpoints = {
  list: (params: BookListQuery = {}) =>
    withQuery(BOOKS_ROOT, { ...params }),

  create: BOOKS_ROOT,

  review: (bookId: string) =>
    `${BOOKS_ROOT}/${encodeURIComponent(bookId)}/review`,

  reviewAction: (bookId: string, reviewId: string) =>
    `${BOOKS_ROOT}/${encodeURIComponent(bookId)}/review/${encodeURIComponent(reviewId)}`,

  flagReview: (bookId: string, reviewId: string) =>
    `${BOOKS_ROOT}/${encodeURIComponent(bookId)}/review/${encodeURIComponent(reviewId)}/flag`,

  helpfulReview: (bookId: string, reviewId: string) =>
    `${BOOKS_ROOT}/${encodeURIComponent(bookId)}/review/${encodeURIComponent(reviewId)}/helpful`,
} as const;

// Admin Review Moderation
export const moderationEndpoints = {
  reviews: `${API_ROOT}/admin/reviews`,
  review: (reviewId: string) =>
    `${API_ROOT}/admin/reviews/${encodeURIComponent(reviewId)}`,
} as const;

// Orders
export const orderEndpoints = {
  base: `${API_ROOT}/orders`,
} as const;

// Shared Carts
const SHARED_CARTS_ROOT = `${API_ROOT}/shared-carts`;

export const sharedCartEndpoints = {
  base: SHARED_CARTS_ROOT,

  cart: (cartId: string) =>
    `${SHARED_CARTS_ROOT}/${encodeURIComponent(cartId)}`,

  members: (cartId: string) =>
    `${SHARED_CARTS_ROOT}/${encodeURIComponent(cartId)}/members`,

  items: (cartId: string) =>
    `${SHARED_CARTS_ROOT}/${encodeURIComponent(cartId)}/items`,

  item: (cartId: string, bookId: string) =>
    `${SHARED_CARTS_ROOT}/${encodeURIComponent(cartId)}/items/${encodeURIComponent(bookId)}`,

  checkout: (cartId: string) =>
    `${SHARED_CARTS_ROOT}/${encodeURIComponent(cartId)}/checkout`,
} as const;

// External Catalogue
const CATALOG_ROOT = `${API_ROOT}/catalog`;

export const catalogEndpoints = {
  gutendex: (params: {
    search?: string;
    languages?: string;
    page?: string | number;
    next?: string;
  } = {}) => {
    const path = withQuery(`${CATALOG_ROOT}/gutendex`, {
      search: params.search,
      languages:
        params.languages && params.languages !== 'all'
          ? params.languages
          : undefined,
      page: params.page,
      next: params.next,
    });

    return path === `${CATALOG_ROOT}/gutendex`
      ? `${CATALOG_ROOT}/gutendex?languages=en`
      : path;
  },

  openlibrary: (params: {
    q?: string;
    page?: string | number;
    limit?: string | number;
  } = {}) =>
    withQuery(`${CATALOG_ROOT}/openlibrary`, {
      q: params.q?.trim() || 'fiction',
      page: params.page ?? 1,
      limit: params.limit ?? 20,
    }),

  google: (params: {
    q?: string;
    startIndex?: string | number;
    maxResults?: string | number;
  } = {}) =>
    withQuery(`${CATALOG_ROOT}/google`, {
      q: params.q?.trim() || 'fiction',
      startIndex: params.startIndex ?? 0,
      maxResults: params.maxResults ?? 20,
    }),
} as const;

// Personal cart uses localStorage.
// Wishlist is saved through PATCH /api/auth/profile.
