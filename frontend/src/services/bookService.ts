import { bookEndpoints, moderationEndpoints } from '@/config/apiEndpoints';
import type { BookListQuery } from '@/config/apiEndpoints';
import { apiRequest, JSON_HEADERS } from '@/services/http';
import type { ApiResult } from '@/services/http';
import type { Book, ModerationReview, Review, ReviewPage } from '@/types';

export interface BookListResponse {
  books?: Book[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  error?: string;
}

export interface BookResponse {
  book?: Book;
  review?: Review;
  error?: string;
}

export interface ReviewPageResponse extends ReviewPage {
  error?: string;
}

export interface ModerationListResponse {
  reviews?: ModerationReview[];
  error?: string;
}

export const bookService = {
  /*Catalogue query (`GET /api/books`). No params returns the full list. */
  list: (params: BookListQuery = {}): Promise<ApiResult<BookListResponse>> =>
    apiRequest<BookListResponse>(bookEndpoints.list(params)),

  //Search paginated title/author matches for header autocomplete.
  suggestions: (
    query: string,
    page: number,
    signal?: AbortSignal
  ): Promise<ApiResult<BookListResponse>> =>
    apiRequest<BookListResponse>(
      bookEndpoints.list({ search: query, page, limit: 20 }),
      { signal }
    ),

  // Add a title to the inventory (`POST /api/books`).
  create: (book: Omit<Book, 'id'>): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(bookEndpoints.create, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(book),
    }),

  //Post a review (POST /api/books/{id}/review)
  addReview: (
    bookId: string,
    rating: number,
    comment: string
  ): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(bookEndpoints.review(bookId), {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ rating, comment }),
    }),

  reviews: (
    bookId: string,
    page = 1,
    limit = 5
  ): Promise<ApiResult<ReviewPageResponse>> =>
    apiRequest<ReviewPageResponse>(
      `${bookEndpoints.review(bookId)}?page=${page}&limit=${limit}`
    ),

  editReview: (
    bookId: string,
    reviewId: string,
    rating: number,
    comment: string
    //edit reviw ka type promise define kra hai
  ): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(bookEndpoints.reviewAction(bookId, reviewId), {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ rating, comment }),
    }),

  deleteReview: (bookId: string, reviewId: string): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(bookEndpoints.reviewAction(bookId, reviewId), {
      method: 'DELETE',
    }),

  flagReview: (
    bookId: string,
    reviewId: string,
    reason: string
  ): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(bookEndpoints.flagReview(bookId, reviewId), {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason }),
    }),

  markReviewHelpful: (
    bookId: string,
    reviewId: string
  ): Promise<ApiResult<{ review?: Review; error?: string }>> =>
    apiRequest<{ review?: Review; error?: string }>(
      bookEndpoints.helpfulReview(bookId, reviewId),
      { method: 'POST' }
    ),

  moderationList: (): Promise<ApiResult<ModerationListResponse>> =>
    apiRequest<ModerationListResponse>(moderationEndpoints.reviews),

  moderateReview: (
    bookId: string,
    reviewId: string,
    decision: 'approve' | 'hide'
  ): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(moderationEndpoints.review(reviewId), {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify({ bookId, decision }),
    }),

  deleteModeratedReview: (
    bookId: string,
    reviewId: string
  ): Promise<ApiResult<BookResponse>> =>
    apiRequest<BookResponse>(
      `${moderationEndpoints.review(reviewId)}?bookId=${encodeURIComponent(bookId)}`,
      { method: 'DELETE' }
    ),
};
