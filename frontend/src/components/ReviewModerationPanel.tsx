'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, message, Popconfirm, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { bookService } from '@/services/bookService';
import { useBookStore } from '@/context/BookStoreContext';
import type { ModerationReview } from '@/types';

const { Text } = Typography;

export const ReviewModerationPanel: React.FC = () => {
  const { updateBook } = useBookStore();
  const [reviews, setReviews] = useState<ModerationReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, data } = await bookService.moderationList();
      if (!ok) {
        setReviews([]);
        message.error(data.error || 'Could not load flagged reviews.');
        return;
      }
      setReviews(data.reviews || []);
    } catch {
      message.error('Network error while loading flagged reviews.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const moderate = async (review: ModerationReview, decision: 'approve' | 'hide') => {
    setActingId(review.id);
    try {
      const { ok, data } = await bookService.moderateReview(
        review.bookId,
        review.id,
        decision
      );
      if (!ok) {
        message.error(data.error || 'Could not moderate this review.');
        return;
      }
      if (data.book) updateBook(data.book);
      setReviews((previous) => previous.filter((item) => item.id !== review.id));
      message.success(decision === 'approve' ? 'Review approved.' : 'Review hidden.');
    } catch {
      message.error('Network error while moderating the review.');
    } finally {
      setActingId(null);
    }
  };

  const remove = async (review: ModerationReview) => {
    setActingId(review.id);
    try {
      const { ok, data } = await bookService.deleteModeratedReview(
        review.bookId,
        review.id
      );
      if (!ok) {
        message.error(data.error || 'Could not delete this review.');
        return;
      }
      if (data.book) updateBook(data.book);
      setReviews((previous) => previous.filter((item) => item.id !== review.id));
      message.success('Review deleted.');
    } catch {
      message.error('Network error while deleting the review.');
    } finally {
      setActingId(null);
    }
  };

  const columns: ColumnsType<ModerationReview> = [
    {
      title: 'Book',
      dataIndex: 'bookTitle',
      key: 'bookTitle',
      render: (title: string, review) => (
        <div>
          <Text strong>{title}</Text>
          <div><Text type="secondary">By {review.user}</Text></div>
        </div>
      ),
    },
    {
      title: 'Review',
      dataIndex: 'comment',
      key: 'comment',
      render: (comment: string, review) => (
        <div>
          <div>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</div>
          <div>{comment}</div>
          <Text type="secondary">{review.date}</Text>
        </div>
      ),
    },
    {
      title: 'Report reasons',
      dataIndex: 'flags',
      key: 'flags',
      render: (flags: ModerationReview['flags']) =>
        flags.length > 0
          ? flags.map((flag, index) => (
              <div key={`${flag.date}-${index}`}>
                <Tag color="orange">{flag.date}</Tag> {flag.reason}
              </div>
            ))
          : <Text type="secondary">Pending review edit</Text>,
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_value, review) => (
        <Space wrap>
          <Button
            type="primary"
            size="small"
            loading={actingId === review.id}
            onClick={() => moderate(review, 'approve')}
          >
            Approve
          </Button>
          <Button
            size="small"
            disabled={actingId === review.id}
            onClick={() => moderate(review, 'hide')}
          >
            Hide
          </Button>
          <Popconfirm
            title="Delete this review permanently?"
            onConfirm={() => remove(review)}
            okText="Delete"
            cancelText="Cancel"
          >
            <Button danger size="small" disabled={actingId === review.id}>
              Delete
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      className="review-moderation-card"
      title="Review Moderation"
      extra={<Button onClick={() => void loadReviews()}>Refresh</Button>}
    >
      <Table
        columns={columns}
        dataSource={reviews}
        rowKey={(review) => `${review.bookId}-${review.id}`}
        loading={loading}
        pagination={{ pageSize: 5 }}
        locale={{ emptyText: 'No reviews are waiting for moderation.' }}
        scroll={{ x: 760 }}
      />
    </Card>
  );
};
