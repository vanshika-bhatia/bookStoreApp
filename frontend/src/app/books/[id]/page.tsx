'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Input, Modal, Select, Spin, message } from 'antd';
import { HeartFilled, HeartOutlined, StarFilled } from '@ant-design/icons';
import { useBookStore } from '@/context/BookStoreContext';
import { PageLayout } from '@/components/PageLayout';
import {
  FALLBACK_IMAGE,
  formatPrice,
  handleBookCoverError,
} from '@/components/SiteBookCard';
import { bookService } from '@/services/bookService';
import { sharedCartService } from '@/services/sharedCartService';
import type { SharedCart } from '@/services/sharedCartService';
import type { Review } from '@/types';

const REVIEW_PAGE_SIZE = 5;

export default function BookDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    books,
    catalogLoading,
    addToCart,
    toggleWishlist,
    isInWishlist,
    addReview,
    user,
    updateBook,
    setAuthModalTab,
    setIsAuthModalOpen,
  } = useBookStore();

  const book = useMemo(() => books.find((item) => item.id === params.id), [books, params.id]);
  const bookId = book?.id;
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewPageData, setReviewPageData] = useState<Awaited<ReturnType<typeof bookService.reviews>>['data'] | null>(null);
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewRefreshKey, setReviewRefreshKey] = useState(0);
  const [reviewLoading, setReviewLoading] = useState(true);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [reviewActionId, setReviewActionId] = useState<string | null>(null);
  const [helpfulPending, setHelpfulPending] = useState<Set<string>>(new Set());
  const [flaggingReviewId, setFlaggingReviewId] = useState<string | null>(null);
  const [flagReason, setFlagReason] = useState('');
  const [flagSubmitting, setFlagSubmitting] = useState(false);
  const [sharedCarts, setSharedCarts] = useState<SharedCart[]>([]);
  const [selectedSharedCartId, setSelectedSharedCartId] = useState('');
  const [sharedCartDialogOpen, setSharedCartDialogOpen] = useState(false);
  const [sharedCartBusy, setSharedCartBusy] = useState(false);

  const refreshReviews = useCallback(() => {
    setReviewPage(1);
    setReviewRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    setReviewPage(1);
    setReviewPageData(null);
    setEditingReviewId(null);
  }, [params.id]);

  useEffect(() => {
    if (!bookId) return;

    let cancelled = false;
    setReviewLoading(true);
    void bookService
      .reviews(bookId, reviewPage, REVIEW_PAGE_SIZE)
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setReviewPageData(null);
          message.error(data.error || 'Could not load reviews.');
          return;
        }
        setReviewPageData(data);
        if (data.page !== reviewPage) setReviewPage(data.page);
      })
      .catch(() => {
        if (!cancelled) {
          setReviewPageData(null);
          message.error('Network error while loading reviews.');
        }
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, reviewPage, reviewRefreshKey, user?.id]);

  if (catalogLoading && !book) {
    return (
      <PageLayout crumbs={[{ label: 'Book' }]}>
        <div style={{ display: 'flex', justifyContent: 'center', padding: '120px 0' }}>
          <Spin size="large" />
        </div>
      </PageLayout>
    );
  }

  if (!book) {
    return (
      <PageLayout crumbs={[{ label: 'Book' }]}>
        <div className="site-container empty-state">
          <div className="empty-state__title">Book not found</div>
          <div className="empty-state__text">This title may have been removed from the catalogue.</div>
          <button type="button" className="btn btn--maroon" onClick={() => router.push('/')}>
            Back to books
          </button>
        </div>
      </PageLayout>
    );
  }

  const outOfStock = book.stock <= 0;
  const reviews = reviewPageData?.reviews || [];
  const myReview = reviewPageData?.myReview || null;
  const totalReviews = reviewPageData?.totalReviews || 0;
  const averageRating = reviewPageData?.averageRating ?? null;
  const ratingDistribution = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: reviewPageData?.distribution[stars] || 0,
  }));
  const reviewsToRender =
    myReview && !reviews.some((review) => review.id === myReview.id)
      ? [myReview, ...reviews]
      : reviews;
  const bookNumber = Math.max(1, books.findIndex((item) => item.id === book.id) + 1);

  const updateReviewInPage = (reviewId: string, update: (review: Review) => Review) => {
    setReviewPageData((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        reviews: previous.reviews.map((review) =>
          review.id === reviewId ? update(review) : review
        ),
        myReview:
          previous.myReview?.id === reviewId
            ? update(previous.myReview)
            : previous.myReview,
      };
    });
  };

  const beginSignIn = () => {
    setAuthModalTab('login');
    setIsAuthModalOpen(true);
    message.warning('Please sign in to continue.');
  };

  const openSharedCartPicker = async () => {
    if (!user) {
      beginSignIn();
      return;
    }
    if (!book || book.stock <= 0) return;

    setSharedCartBusy(true);
    try {
      const result = await sharedCartService.list();
      if (!result.ok) {
        throw new Error(result.data.error || `Unable to load shared carts (${result.status}).`);
      }

      const availableCarts = result.data.carts || [];
      if (availableCarts.length === 0) {
        message.info('Create or join a shared cart before adding books.');
        router.push('/shared-cart');
        return;
      }

      setSharedCarts(availableCarts);
      setSelectedSharedCartId(availableCarts[0].id);
      setSharedCartDialogOpen(true);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Unable to load shared carts.');
    } finally {
      setSharedCartBusy(false);
    }
  };

  const addBookToSharedCart = async () => {
    if (!book || !selectedSharedCartId) return;

    setSharedCartBusy(true);
    try {
      const result = await sharedCartService.addBook(selectedSharedCartId, book.id);
      if (!result.ok) {
        throw new Error(result.data.error || `Unable to add book (${result.status}).`);
      }
      setSharedCartDialogOpen(false);
      message.success(`Added "${book.title}" to the shared cart.`);
    } catch (error) {
      message.error(error instanceof Error ? error.message : 'Unable to add book to shared cart.');
    } finally {
      setSharedCartBusy(false);
    }
  };


  //post a review
  const submitReview = async () => {
    if (!user) {
      beginSignIn();
      return;
    }
    if (reviewPageData?.hasReviewed) {
      message.warning('You have already reviewed this book. You can edit your review below.');
      return;
    }
    if (!comment.trim()) {
      message.warning('Please write your review before submitting.');
      return;
    }
    setSubmitting(true);
    const ok = await addReview(book.id, rating, comment);
    setSubmitting(false);
    if (ok) {
      setComment('');
      setRating(5);
      refreshReviews();
    }
  };

  const saveReviewEdit = async (reviewId: string) => {
    if (!editComment.trim()) {
      message.warning('Please write your review before saving.');
      return;
    }
    setReviewActionId(reviewId);
    try {
      const { ok, data } = await bookService.editReview(
        book.id,
        reviewId,
        editRating,
        editComment
      );
      if (!ok) {
        message.error(data.error || 'Could not update your review.');
        return;
      }
      if (data.book) updateBook(data.book);
      message.success('Review updated and submitted for moderation.');
      setEditingReviewId(null);
      refreshReviews();
    } catch {
      message.error('Network error while updating your review.');
    } finally {
      setReviewActionId(null);
    }
  };

  const deleteOwnReview = (reviewId: string) => {
    Modal.confirm({
      title: 'Delete your review?',
      content: 'This will permanently remove your review and update the book rating.',
      okText: 'Delete review',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        setReviewActionId(reviewId);
        try {
          const { ok, data } = await bookService.deleteReview(book.id, reviewId);
          if (!ok) {
            message.error(data.error || 'Could not delete your review.');
            return;
          }
          if (data.book) updateBook(data.book);
          message.success('Your review was deleted.');
          setEditingReviewId(null);
          refreshReviews();
        } catch {
          message.error('Network error while deleting your review.');
        } finally {
          setReviewActionId(null);
        }
      },
    });
  };

  const markHelpful = async (review: Review) => {
    if (!user) {
      beginSignIn();
      return;          //Without return, the function could continue and try to submit a helpful vote even though the user is not logged in.

    }
    if (review.hasVotedHelpful || helpfulPending.has(review.id)) return;

    //This stores the review's current helpful count.
    const previousCount = review.helpfulCount || 0;
    //Optimistic UI updating
    updateReviewInPage(review.id, (current) => ({
      ...current,     //Copies all existing properties of the review.
      helpfulCount: previousCount + 1,
      hasVotedHelpful: true,
    }));
    setHelpfulPending((previous) => new Set(previous).add(review.id));    //Creates a new Set by copying the previous Set.
    try {
      const { ok, data } = await bookService.markReviewHelpful(book.id, review.id);
      if (!ok || !data.review) {
        updateReviewInPage(review.id, (current) => ({
          ...current,
          helpfulCount: previousCount,
          hasVotedHelpful: false,
        }));
        message.error(data.error || 'Could not mark this review as helpful.');
        return;
      }
      const savedReview = data.review;
      updateReviewInPage(review.id, () => savedReview);
    } catch {

      //if request fails frontend rollback the optimistic change
      updateReviewInPage(review.id, (current) => ({
        ...current,
        helpfulCount: previousCount,
        hasVotedHelpful: false,
      }));
      message.error('Network error while marking the review as helpful.');
    } finally {
      setHelpfulPending((previous) => {
        const next = new Set(previous);
        next.delete(review.id);
        return next;
      });
    }
  };

  const openFlagDialog = (review: Review) => {
    if (!user) {
      beginSignIn();
      return;         //Without return, the function could continue and try to submit a helpful vote even though the user is not logged in.

    }
    if (review.isOwn) {
      message.warning('You cannot report your own review.');
      return;
    }
    setFlagReason('');
    setFlaggingReviewId(review.id);
  };

  const submitFlag = async () => {
    if (!flaggingReviewId) return;
    if (!flagReason.trim()) {
      message.warning('Please provide a reason for reporting this review.');
      return;
    }
    setFlagSubmitting(true);
    try {
      const { ok, data } = await bookService.flagReview(
        book.id,
        flaggingReviewId,
        flagReason
      );
      if (!ok) {
        message.error(data.error || 'Could not submit the report.');
        return;
      }
      if (data.book) updateBook(data.book);
      message.success('Thank you. The review has been submitted for moderation.');
      setFlaggingReviewId(null);
      setFlagReason('');
      refreshReviews();
    } catch {
      message.error('Network error while submitting the report.');
    } finally {
      setFlagSubmitting(false);
    }
  };

  return (
    <PageLayout crumbs={[{ label: `Book(${String(bookNumber).padStart(2, '0')})` }]}>
      <div className="site-container product-page">
        <div className="product-layout">
          <div className="product-gallery">
            <div className="product-gallery__main">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={book.coverImage || FALLBACK_IMAGE}
                alt={book.title}
                onError={handleBookCoverError}
              />
            </div>
            <div className="product-gallery__thumbs">
              <button
                type="button"
                className="product-gallery__thumb is-active"
                aria-label="View book cover"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={book.coverImage || FALLBACK_IMAGE}
                  alt=""
                  onError={handleBookCoverError}
                />
              </button>
            </div>

            <div className="product-buy">
              <button
                type="button"
                className="btn btn--maroon"
                disabled={outOfStock}
                onClick={() => addToCart(book)}
              >
                Add to bag
              </button>

              <button
                type="button"
                className="btn btn--outline"
                disabled={outOfStock || sharedCartBusy}
                onClick={() => void openSharedCartPicker()}
              >
                {sharedCartBusy ? 'Please wait...' : 'Add to shared cart'}
              </button>

              <button
                type="button"
                className="btn btn--outline"
                onClick={() => toggleWishlist(book.id)}
              >
                {isInWishlist(book.id) ? <HeartFilled /> : <HeartOutlined />} Wishlist
              </button>
            </div>
          </div>

          <div className="product-info">
            <h1 className="product-info__title">{book.title}</h1>
            <div className="product-info__author">by {book.author}</div>

            <div className="product-info__rating">
              {!reviewPageData ? (
                <span className="rating-empty">
                  {reviewLoading ? 'Loading rating…' : 'Rating unavailable'}
                </span>
              ) : averageRating === null ? (
                <span className="rating-empty">No ratings yet</span>
              ) : (
                <span className="rating-chip">
                  {averageRating.toFixed(1)} <StarFilled />
                </span>
              )}
              {reviewPageData && (
                <span className="review-count">
                  ({totalReviews} {totalReviews === 1 ? 'review' : 'reviews'})
                </span>
              )}
            </div>

            {reviewPageData && (
              <div className="rating-summary" role="group" aria-label="Rating distribution">
                {ratingDistribution.map(({ stars, count }) => (
                  <div className="rating-summary__row" key={stars}>
                    <span>{stars} star</span>
                    <div
                      className="rating-summary__track"
                      role="img"
                      aria-label={`${count} of ${totalReviews} reviews gave ${stars} stars`}
                    >
                      <span
                        className="rating-summary__fill"
                        style={{
                          width: `${totalReviews > 0 ? (count / totalReviews) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <span className="rating-summary__count">{count}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="product-info__price">
              <span className="price price--lg">{formatPrice(book.price)}</span>
              {book.originalPrice ? (
                <span className="price-original price-original--lg">
                  {formatPrice(book.originalPrice)}
                </span>
              ) : null}
            </div>

            {outOfStock && <div className="product-stock product-stock--out">Out of stock</div>}

            <div className="product-info__label">Book Detail</div>
            <p className="product-info__desc">
              {book.description}
              {book.publisher ? ` Published by ${book.publisher}.` : ''}
              {book.pages ? ` ${book.pages} pages.` : ''}
              {book.language ? ` Language: ${book.language}.` : ''}
            </p>

            <section className="feedback-panel">
              <h2 className="feedback-panel__title">Customer Feedback</h2>
              {reviewPageData?.hasReviewed ? (
                <p className="feedback-notice">
                  You have already reviewed this book. You can edit or delete your review below.
                </p>
              ) : (
                <div className="feedback-form">
                  <div className="feedback-form__label">Overall rating</div>
                  <div className="feedback-stars">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={star <= rating ? 'is-active' : ''}
                        onClick={() => setRating(star)}
                        aria-label={`${star} star`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder="Write your review"
                    aria-label="Write your review"
                    maxLength={2000}
                  />
                  <div className="feedback-form__actions">
                    <button
                      type="button"
                      className="btn btn--blue"
                      onClick={submitReview}
                      disabled={submitting}
                    >
                      {submitting ? 'Submitting…' : user ? 'Submit review' : 'Sign in to review'}
                    </button>
                  </div>
                </div>
              )}

              {reviewLoading ? (
                <div className="review-loading"><Spin size="small" /> Loading reviews…</div>
              ) : !reviewPageData ? (
                <div className="reviews-empty">
                  Reviews are unavailable right now. Please try again later.
                </div>
              ) : reviewsToRender.length > 0 ? (
                <div className="review-list">
                  {reviewsToRender.map((review) => (
                    <article className="review-item" key={review.id}>
                      <div className="review-item__avatar">{review.initials}</div>
                      <div className="review-item__body">
                        <div className="review-item__name">{review.user}</div>
                        <div className="review-item__stars">
                          {'★'.repeat(Math.round(review.rating))}
                          {'☆'.repeat(Math.max(0, 5 - Math.round(review.rating)))}
                        </div>
                        {review.isOwn && review.moderationStatus !== 'approved' && (
                          <div className="review-item__status">
                            {review.moderationStatus === 'hidden' ? 'Hidden by moderation' : 'Awaiting moderation'}
                          </div>
                        )}
                        {editingReviewId === review.id ? (
                          <div className="review-edit">
                            <div className="feedback-stars">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  className={star <= editRating ? 'is-active' : ''}
                                  onClick={() => setEditRating(star)}
                                  aria-label={`${star} star`}
                                >
                                  ★
                                </button>
                              ))}
                            </div>
                            <Input.TextArea
                              value={editComment}
                              onChange={(event) => setEditComment(event.target.value)}
                              maxLength={2000}
                              rows={3}
                              aria-label="Edit your review"
                            />
                            <div className="review-item__actions">
                              <button
                                type="button"
                                className="btn btn--outline"
                                onClick={() => setEditingReviewId(null)}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                className="btn btn--blue"
                                disabled={reviewActionId === review.id}
                                onClick={() => saveReviewEdit(review.id)}
                              >
                                {reviewActionId === review.id ? 'Saving…' : 'Save review'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="review-item__comment">{review.comment}</p>
                        )}
                        {editingReviewId !== review.id && (
                          <div className="review-item__actions">
                            {review.isOwn ? (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--outline"
                                  onClick={() => {
                                    setEditingReviewId(review.id);
                                    setEditRating(review.rating);
                                    setEditComment(review.comment);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--outline"
                                  disabled={reviewActionId === review.id}
                                  onClick={() => deleteOwnReview(review.id)}
                                >
                                  Delete
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--outline"
                                  disabled={review.isOwn || review.hasVotedHelpful || helpfulPending.has(review.id)}
                                  onClick={() => markHelpful(review)}
                                >
                                  {helpfulPending.has(review.id)
                                    ? 'Saving…'
                                    : `Helpful (${review.helpfulCount || 0})`}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--outline"
                                  disabled={review.hasReported}
                                  onClick={() => openFlagDialog(review)}
                                >
                                  {review.hasReported ? 'Reported' : 'Report'}
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="reviews-empty">
                  No reviews yet. Be the first to share your opinion.
                </div>
              )}

              {!reviewLoading && (reviewPageData?.totalPages || 0) > 1 && (
                <nav className="review-pagination" aria-label="Review pages">
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={reviewPage <= 1}
                    onClick={() => setReviewPage((current) => Math.max(1, current - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {reviewPageData?.page || reviewPage} of {reviewPageData?.totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={reviewPage >= (reviewPageData?.totalPages || 1)}
                    onClick={() =>
                      setReviewPage((current) =>
                        Math.min(reviewPageData?.totalPages || current, current + 1)
                      )
                    }
                  >
                    Next
                  </button>
                </nav>
              )}
            </section>
          </div>
        </div>
      </div>
      <Modal
        title="Add book to shared cart"
        open={sharedCartDialogOpen}
        onCancel={() => setSharedCartDialogOpen(false)}
        onOk={() => void addBookToSharedCart()}
        okText="Add book"
        confirmLoading={sharedCartBusy}
        okButtonProps={{ disabled: !selectedSharedCartId }}
      >
        <p>Select which shared cart should receive this book.</p>
        <Select
          value={selectedSharedCartId || undefined}
          onChange={setSelectedSharedCartId}
          options={sharedCarts.map((cart) => ({
            value: cart.id,
            label: `${cart.ownerId === user?.id ? 'Owned by you' : `Owned by ${cart.owner.name}`} · ${cart.id.slice(-6)}`,
          }))}
          style={{ width: '100%' }}
          aria-label="Select shared cart"
        />
      </Modal>
      <Modal
        title="Report this review"
        open={Boolean(flaggingReviewId)}
        onCancel={() => setFlaggingReviewId(null)}
        onOk={submitFlag}
        okText={flagSubmitting ? 'Submitting…' : 'Submit report'}
        confirmLoading={flagSubmitting}
        okButtonProps={{ disabled: !flagReason.trim() }}
      >
        <p style={{ marginBottom: 12 }}>
          Tell us why this review should be checked by a moderator.
        </p>
        <Input.TextArea
          value={flagReason}
          onChange={(event) => setFlagReason(event.target.value)}
          maxLength={500}
          rows={4}
          showCount
          placeholder="Reason for reporting"
          aria-label="Reason for reporting"
        />
      </Modal>
    </PageLayout>
  );
}
