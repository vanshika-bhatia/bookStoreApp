import { randomUUID } from 'crypto';
import type { PipelineStage } from 'mongoose';
import connectMongoDB from '@/lib/mongodb';
import BookModel, { StoredReview } from '@/models/Book';
import UserModel, { IUser } from '@/models/User';
import { invalidateCatalogCache } from '@/lib/catalogCache';
import { mapBook } from '@/lib/mappers';
import { verifyToken } from '@/lib/jwt';
import type { Review } from '@/types';

const MAX_REVIEW_LENGTH = 2000;
const MAX_FLAG_REASON_LENGTH = 500;
const DEFAULT_REVIEW_PAGE_SIZE = 5;
const MAX_REVIEW_PAGE_SIZE = 50;

type ServiceError = { error: string; status: 400 | 401 | 403 | 404 | 409 };
type ReviewValidation =
  | { rating: number; comment: string }
  | { error: string; status: 400 };
interface ReviewAggregationResult {
  page: StoredReview[];
  summary: {
    totalReviews: number;
    ratingSum: number;
    stars5: number;
    stars4: number;
    stars3: number;
    stars2: number;
    stars1: number;
  }[];
  mine: StoredReview[];
}

function getVisibleReviews(reviews: StoredReview[] = []) {
  return reviews.filter(
    (review) =>
      (!review.moderationStatus || review.moderationStatus === 'approved') &&
      Number.isFinite(Number(review.rating)) &&
      Number(review.rating) >= 1 &&
      Number(review.rating) <= 5
  );
}

function publicReview(review: StoredReview, viewerId?: string): Review {
  const isOwn = Boolean(viewerId && review.userId === viewerId);
  return {
    id: review.id,
    user: review.user,
    initials: review.initials,
    rating: review.rating,
    comment: review.comment,
    date: review.date,
    helpfulCount: review.helpfulVoterIds?.length || 0,
    hasVotedHelpful: Boolean(viewerId && review.helpfulVoterIds?.includes(viewerId)),
    hasReported: Boolean(viewerId && review.flags?.some((flag) => flag.userId === viewerId)),
    isOwn,
    ...(isOwn ? { moderationStatus: review.moderationStatus || 'approved' } : {}),
  };
}

function validateReview(body: unknown): ReviewValidation {
  const input =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const rating = input.rating;
  const comment = typeof input.comment === 'string' ? input.comment.trim() : '';

  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: 'Rating must be a whole number from 1 to 5.', status: 400 as const };
  }
  if (!comment) {
    return { error: 'Please write your review.', status: 400 as const };
  }
  if (comment.length > MAX_REVIEW_LENGTH) {
    return {
      error: `Reviews must be ${MAX_REVIEW_LENGTH} characters or fewer.`,
      status: 400 as const,
    };
  }
  return { rating, comment };
}

async function getCustomer(token: string | null): Promise<{ user: IUser } | ServiceError> {
  const payload = token ? verifyToken(token) : null;
  if (!payload) return { error: 'Please sign in to continue.', status: 401 as const };

  const user = await UserModel.findById(payload.userId);
  if (!user) return { error: 'Your account could not be found.', status: 401 as const };
  if (user.role !== 'customer') {
    return { error: 'A customer account is required for this action.', status: 403 as const };
  }
  return { user };
}

async function getAdministrator(token: string | null): Promise<{ user: IUser } | ServiceError> {     //This describes the type of value the function will return.
  const payload = token ? verifyToken(token) : null;
  if (!payload) return { error: 'Administrator sign-in is required.', status: 401 as const };

  const user = await UserModel.findById(payload.userId);
  if (!user || user.role !== 'admin' || !user.isEmailVerified) {
    return { error: 'Administrator access is required.', status: 403 as const };
  }
  return { user };
}

async function refreshStoredSummary(bookId: string) {
  const approvedReviews = {
    $filter: {
      input: { $ifNull: ['$reviews', []] },
      as: 'review',
      cond: {
        $and: [
          { $eq: [{ $ifNull: ['$$review.moderationStatus', 'approved'] }, 'approved'] },
          { $gte: ['$$review.rating', 1] },
          { $lte: ['$$review.rating', 5] },
        ],
      },
    },
  };

  await BookModel.collection.updateOne(
    { id: bookId },
    [
      {
        $set: {
          reviewCount: { $size: approvedReviews },
          rating: {
            $ifNull: [
              {
                $avg: {
                  $map: {
                    input: approvedReviews,
                    as: 'review',
                    in: '$$review.rating',
                  },
                },
              },
              0,
            ],
          },
        },
      },
    ]
  );
  invalidateCatalogCache();
  return BookModel.findOne({ id: bookId });
}

export async function getBookReviews(
  bookId: string,
  page = 1,
  requestedLimit = DEFAULT_REVIEW_PAGE_SIZE,
  token: string | null = null
) {
  await connectMongoDB();
  const safeLimit = Number.isFinite(requestedLimit)
    ? Math.min(MAX_REVIEW_PAGE_SIZE, Math.max(1, Math.floor(requestedLimit)))
    : DEFAULT_REVIEW_PAGE_SIZE;
  const requestedPage = Math.max(1, Math.floor(page) || 1);
  const viewerId = token ? verifyToken(token)?.userId : undefined;
  const publicFilter = {
    'reviews.rating': { $gte: 1, $lte: 5 },
    $or: [
      { 'reviews.moderationStatus': 'approved' },
      { 'reviews.moderationStatus': { $exists: false } },
    ],
  };
  const minePipeline: PipelineStage.FacetPipelineStage[] = viewerId
    ? [
        { $match: { 'reviews.userId': viewerId } },
        { $sort: { 'reviews.date': -1 } },
        { $limit: 1 },
        { $replaceRoot: { newRoot: '$reviews' } },
      ]
    : [{ $match: { _id: { $exists: false } } }];
  const [aggregate] = await BookModel.aggregate<ReviewAggregationResult>([
    { $match: { id: bookId } },
    { $unwind: { path: '$reviews', preserveNullAndEmptyArrays: true } },
    {
      $facet: {
        page: [
          { $match: publicFilter },
          { $sort: { 'reviews.date': -1 } },
          { $skip: (requestedPage - 1) * safeLimit },
          { $limit: safeLimit },
          { $replaceRoot: { newRoot: '$reviews' } },
        ],
        summary: [
          { $match: publicFilter },
          {
            $group: {
              _id: null,
              totalReviews: { $sum: 1 },
              ratingSum: { $sum: '$reviews.rating' },
              stars5: {
                $sum: {
                  $cond: [
                    { $eq: [{ $floor: { $add: ['$reviews.rating', 0.5] } }, 5] },
                    1,
                    0,
                  ],
                },
              },
              stars4: {
                $sum: {
                  $cond: [
                    { $eq: [{ $floor: { $add: ['$reviews.rating', 0.5] } }, 4] },
                    1,
                    0,
                  ],
                },
              },
              stars3: {
                $sum: {
                  $cond: [
                    { $eq: [{ $floor: { $add: ['$reviews.rating', 0.5] } }, 3] },
                    1,
                    0,
                  ],
                },
              },
              stars2: {
                $sum: {
                  $cond: [
                    { $eq: [{ $floor: { $add: ['$reviews.rating', 0.5] } }, 2] },
                    1,
                    0,
                  ],
                },
              },
              stars1: {
                $sum: {
                  $cond: [
                    { $eq: [{ $floor: { $add: ['$reviews.rating', 0.5] } }, 1] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        mine: minePipeline,
      },
    },
  ]).exec();
  if (!aggregate) return { error: 'Book not found.', status: 404 as const };

  const summary = aggregate.summary[0];
  const totalReviews = summary?.totalReviews || 0;
  const totalPages = Math.max(1, Math.ceil(totalReviews / safeLimit));
  const safePage = Math.min(requestedPage, totalPages);
  const myReview = aggregate.mine[0];
  const distribution: Record<number, number> = {
    5: summary?.stars5 || 0,
    4: summary?.stars4 || 0,
    3: summary?.stars3 || 0,
    2: summary?.stars2 || 0,
    1: summary?.stars1 || 0,
  };
  const averageRating =
    totalReviews > 0
      ? Math.round(((summary?.ratingSum || 0) / totalReviews) * 10) / 10
      : null;

  return {
    success: true,
    reviews: aggregate.page.map((review) => publicReview(review, viewerId)),
    page: safePage,
    limit: safeLimit,
    totalReviews,
    totalPages,
    averageRating,
    distribution,
    hasReviewed: Boolean(myReview),
    myReview: myReview ? publicReview(myReview, viewerId) : null,
    status: 200 as const,
  };
}

export async function addReview(
  bookId: string,
  token: string | null,
  body: unknown
) {
  await connectMongoDB();
  const customer = await getCustomer(token);
  if ('error' in customer) return customer;

  //Rating aur comment validate karta hai
  const validated = validateReview(body);
  if ('error' in validated) return validated;

  const bookExists = await BookModel.exists({ id: bookId });
  if (!bookExists) return { error: 'Book not found.', status: 404 as const };

  const name = customer.user.name || 'Reader';
  const review: StoredReview = {
    id: `rev-${randomUUID()}`,
    user: name,
    userId: String(customer.user._id),
    initials: name
      .split(' ')
      .map((part) => part.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase(),
    rating: validated.rating,
    comment: validated.comment,
    date: new Date().toISOString().split('T')[0],
    moderationStatus: 'approved',
    flags: [],
    helpfulVoterIds: [],
  };

  const updated = await BookModel.findOneAndUpdate(
    {
      id: bookId,
      reviews: { $not: { $elemMatch: { userId: String(customer.user._id) } } },
    },
    { $push: { reviews: review } },
    { new: true, runValidators: true }
  );

  if (!updated) {
    const stillExists = await BookModel.exists({ id: bookId });
    return stillExists
      ? { error: 'You have already reviewed this book.', status: 409 as const }
      : { error: 'Book not found.', status: 404 as const };
  }

  const book = await refreshStoredSummary(bookId);
  if (!book) return { error: 'Book not found.', status: 404 as const };
  return {
    success: true,
    book: mapBook(book),
    review: publicReview(review, String(customer.user._id)),
    status: 201 as const,
  };
}

export async function editReview(
  bookId: string,
  reviewId: string,
  token: string | null,
  body: unknown
) {
  await connectMongoDB();
  const customer = await getCustomer(token);
  if ('error' in customer) return customer;

  const validated = validateReview(body);
  if ('error' in validated) return validated;

  const userId = String(customer.user._id);
  const updated = await BookModel.findOneAndUpdate(
    {
      id: bookId,
      reviews: { $elemMatch: { id: reviewId, userId } },
    },
    {
      $set: {
        'reviews.$[owned].rating': validated.rating,
        'reviews.$[owned].comment': validated.comment,
        'reviews.$[owned].date': new Date().toISOString().split('T')[0],
        'reviews.$[owned].moderationStatus': 'pending',
      },
    },
    {
      new: true,
      runValidators: true,
      arrayFilters: [{ 'owned.id': reviewId, 'owned.userId': userId }],
    }
  );

  if (!updated) {
    const exists = await BookModel.exists({ id: bookId, 'reviews.id': reviewId });
    return exists
      ? { error: 'You can only edit your own review.', status: 403 as const }
      : { error: 'Review not found.', status: 404 as const };
  }

  const book = await refreshStoredSummary(bookId);
  const review = book?.reviews?.find((item) => item.id === reviewId);
  if (!book || !review) return { error: 'Review not found.', status: 404 as const };
  return {
    success: true,
    book: mapBook(book),
    review: publicReview(review, userId),
    status: 200 as const,
  };
}

export async function deleteReview(bookId: string, reviewId: string, token: string | null) {
  await connectMongoDB();
  const customer = await getCustomer(token);
  if ('error' in customer) return customer;

  const userId = String(customer.user._id);
  const result = await BookModel.updateOne(
    { id: bookId, reviews: { $elemMatch: { id: reviewId, userId } } },
    { $pull: { reviews: { id: reviewId, userId } } }
  );

  if (!result.modifiedCount) {
    const exists = await BookModel.exists({ id: bookId, 'reviews.id': reviewId });
    return exists
      ? { error: 'You can only delete your own review.', status: 403 as const }
      : { error: 'Review not found.', status: 404 as const };
  }

  const book = await refreshStoredSummary(bookId);
  if (!book) return { error: 'Book not found.', status: 404 as const };
  return { success: true, book: mapBook(book), status: 200 as const };
}

export async function flagReview(
  bookId: string,
  reviewId: string,
  token: string | null,
  reasonValue: unknown
) {
  await connectMongoDB();
  const customer = await getCustomer(token);
  if ('error' in customer) return customer;

  const reason = typeof reasonValue === 'string' ? reasonValue.trim() : '';
  if (!reason) return { error: 'Please provide a reason for reporting this review.', status: 400 as const };
  if (reason.length > MAX_FLAG_REASON_LENGTH) {
    return {
      error: `The report reason must be ${MAX_FLAG_REASON_LENGTH} characters or fewer.`,
      status: 400 as const,
    };
  }

  const userId = String(customer.user._id);
  const book = await BookModel.findOne({ id: bookId });
  const review = book?.reviews?.find((item) => item.id === reviewId);
  if (!book || !review) return { error: 'Review not found.', status: 404 as const };
  if (review.userId === userId) {
    return { error: 'You cannot report your own review.', status: 400 as const };
  }

  const result = await BookModel.updateOne(
    {
      id: bookId,
      reviews: {
        $elemMatch: {   // find the matching review in review array
          id: reviewId,
          moderationStatus: { $in: ['approved', null] },    //in means field value must match one of the value in given array
          'flags.userId': { $ne: userId },      // ne-->not equal
        },
      },
    },
    {
      $push: {
        'reviews.$[target].flags': {
          userId,
          reason,
          date: new Date().toISOString().split('T')[0],
        },
      },
      $set: { 'reviews.$[target].moderationStatus': 'pending' },
    },
    {
      arrayFilters: [
        {
          'target.id': reviewId,
          'target.moderationStatus': { $in: ['approved', null] },
          'target.flags.userId': { $ne: userId },
        },
      ],
    }
  );

  if (!result.modifiedCount) {
    return { error: 'This review has already been reported or is not available.', status: 409 as const };
  }

  const updated = await refreshStoredSummary(bookId);
  if (!updated) return { error: 'Book not found.', status: 404 as const };
  return { success: true, book: mapBook(updated), status: 200 as const };
}

export async function markReviewHelpful(
  bookId: string,
  reviewId: string,
  token: string | null
) {
  await connectMongoDB();
  const customer = await getCustomer(token);
  if ('error' in customer) return customer;

  const userId = String(customer.user._id);
  const currentBook = await BookModel.findOne({ id: bookId }).select('reviews');
  const currentReview = currentBook?.reviews?.find((item) => item.id === reviewId);
  if (!currentReview || !getVisibleReviews([currentReview])[0]) {
    return { error: 'Review not found.', status: 404 as const };
  }
  if (currentReview.userId === userId) {
    return { error: 'You cannot mark your own review as helpful.', status: 400 as const };
  }

  const result = await BookModel.updateOne(
    {
      id: bookId,
      reviews: {
        $elemMatch: {
          id: reviewId,
          moderationStatus: { $in: ['approved', null] },
          helpfulVoterIds: { $ne: userId },
        },
      },
    },

    //$addToSet adds an element only if it doesn't already exist.  -->prevents duplicate helpful votes
    { $addToSet: { 'reviews.$[target].helpfulVoterIds': userId } },
    {
      arrayFilters: [
        {
          'target.id': reviewId,
          'target.moderationStatus': { $in: ['approved', null] },
          'target.helpfulVoterIds': { $ne: userId },
        },
      ],
    }
  );

  if (!result.modifiedCount) {
    const existing = await BookModel.findOne({ id: bookId }).select('reviews').lean();
    const review = existing?.reviews?.find((item) => item.id === reviewId);
    if (!review || review.moderationStatus === 'hidden' || review.moderationStatus === 'pending') {
      return { error: 'Review not found.', status: 404 as const };
    }
    return { error: 'You have already marked this review as helpful.', status: 409 as const };
  }

  const updated = await BookModel.findOne({ id: bookId }).select('reviews').lean();
  const review = updated?.reviews?.find((item) => item.id === reviewId) as StoredReview | undefined;
  if (!review) return { error: 'Review not found.', status: 404 as const };
  return {
    success: true,
    review: publicReview(review, userId),
    status: 200 as const,
  };
}

export async function listFlaggedReviews(token: string | null) {
  await connectMongoDB();
  const administrator = await getAdministrator(token);
  if ('error' in administrator) return administrator;

  const books = await BookModel.find({ 'reviews.moderationStatus': 'pending' })
    .select('id title reviews')
    .lean();
  const reviews = books.flatMap((book) =>
    (book.reviews || [])
      .filter((review) => review.moderationStatus === 'pending')
      .map((review) => ({
        id: review.id,
        bookId: book.id,
        bookTitle: book.title,
        user: review.user,
        rating: review.rating,
        comment: review.comment,
        date: review.date,
        flags: (review.flags || []).map((flag) => ({
          reason: flag.reason,
          date: flag.date,
        })),
      }))
  );

  return { success: true, reviews, status: 200 as const };
}

export async function moderateReview(
  bookId: string,
  reviewId: string,
  token: string | null,
  decision: unknown
) {
  await connectMongoDB();
  const administrator = await getAdministrator(token);
  if ('error' in administrator) return administrator;
  if (decision !== 'approve' && decision !== 'hide') {
    return { error: 'Moderation decision must be approve or hide.', status: 400 as const };
  }

  const book = await BookModel.findOneAndUpdate(
    { id: bookId, 'reviews.id': reviewId },
    {
      $set: {
        'reviews.$.moderationStatus': decision === 'approve' ? 'approved' : 'hidden',
      },
    },
    { new: true }
  );
  if (!book) return { error: 'Review not found.', status: 404 as const };

  const updated = await refreshStoredSummary(bookId);
  if (!updated) return { error: 'Book not found.', status: 404 as const };
  return { success: true, book: mapBook(updated), status: 200 as const };
}

export async function deleteModeratedReview(
  bookId: string,
  reviewId: string,
  token: string | null
) {
  await connectMongoDB();
  const administrator = await getAdministrator(token);
  if ('error' in administrator) return administrator;

  const result = await BookModel.updateOne(
    { id: bookId, 'reviews.id': reviewId },
    { $pull: { reviews: { id: reviewId } } }
  );
  if (!result.modifiedCount) return { error: 'Review not found.', status: 404 as const };

  const book = await refreshStoredSummary(bookId);
  if (!book) return { error: 'Book not found.', status: 404 as const };
  return { success: true, book: mapBook(book), status: 200 as const };
}
