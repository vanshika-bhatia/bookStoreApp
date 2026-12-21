'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useBookStore } from '@/context/BookStoreContext';
import { PageLayout } from '@/components/PageLayout';
import {
  FALLBACK_IMAGE,
  formatPrice,
  handleBookCoverError,
} from '@/components/SiteBookCard';
import type { Order } from '@/types';

interface OrderDateGroup {
  key: string;
  label: string;
  orders: Order[];
}

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOrderDate(order: Order, now: Date): Date | null {
  const createdDate = new Date(order.createdAt);
  const hasCreatedYear = /\b\d{4}\b/.test(order.createdAt);

  if (!Number.isNaN(createdDate.getTime()) && hasCreatedYear) return createdDate;

  const legacyDate = order.orderDate || order.createdAt;
  const hasLegacyYear = /\b\d{4}\b/.test(legacyDate);
  const legacyDateWithYear = hasLegacyYear
    ? legacyDate
    : `${legacyDate}, ${now.getFullYear()}`;
  const parsedDate = new Date(legacyDateWithYear);

  if (!Number.isNaN(parsedDate.getTime())) {
    if (!hasLegacyYear && getLocalDateKey(parsedDate) > getLocalDateKey(now)) {
      parsedDate.setFullYear(parsedDate.getFullYear() - 1);
    }
    return parsedDate;
  }

  return Number.isNaN(createdDate.getTime()) ? null : createdDate;
}

function groupOrdersByDate(orders: Order[], now = new Date()): OrderDateGroup[] {
  const groupedOrders = orders.reduce<Record<string, Order[]>>((groups, order) => {
    const orderDate = getOrderDate(order, now);
    const dateKey = !orderDate
      ? 'unknown'
      : getLocalDateKey(orderDate);

    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(order);
    return groups;
  }, {});

  const todayKey = getLocalDateKey(now);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  return Object.entries(groupedOrders)
    .sort(([firstKey], [secondKey]) => {
      if (firstKey === 'unknown') return 1;
      if (secondKey === 'unknown') return -1;
      return secondKey.localeCompare(firstKey);
    })
    .map(([key, grouped]) => {
      let label: string;

      if (key === todayKey) {
        label = 'Today';
      } else if (key === yesterdayKey) {
        label = 'Yesterday';
      } else if (key === 'unknown') {
        label = 'Date unavailable';
      } else {
        const [year, month, day] = key.split('-').map(Number);
        label = new Intl.DateTimeFormat('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date(year, month - 1, day));
      }

      return { key, label, orders: grouped };
    });
}

export default function OrdersPage() {
  const router = useRouter();
  const { user, orders, authReady } = useBookStore();

  useEffect(() => {
    if (authReady && !user) router.replace('/login');
  }, [authReady, user, router]);

  if (!authReady || !user) return null;

  const mine = orders.filter(
    (order) => order.userId === user.id || order.customerEmail === user.email
  );
  const orderGroups = groupOrdersByDate(mine);

  return (
    <PageLayout crumbs={[{ label: 'My Order' }]}>
      <div className="site-container orders-page">
        {mine.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__title">No orders yet</div>
            <div className="empty-state__text">Your placed orders will appear here.</div>
            <Link href="/" className="btn btn--maroon">
              Start shopping
            </Link>
          </div>
        ) : (
          <div className="orders-list">
            {orderGroups.map((group) => (
              <section className="order-date-group" key={group.key}>
                <h2 className="order-date-group__heading">{group.label}</h2>
                <div className="order-date-group__orders">
                  {group.orders.map((order) => {
                    const first = order.items[0];
                    const createdDate = new Date(order.createdAt);
                    const placedDate =
                      order.orderDate ||
                      (Number.isNaN(createdDate.getTime())
                        ? order.createdAt
                        : new Intl.DateTimeFormat('en-US', {
                            month: 'long',
                            day: '2-digit',
                          }).format(createdDate));

                    return (
                      <article className="order-card" key={order.id}>
                        <div className="order-card__thumb">
                          {first ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={first.book.coverImage || FALLBACK_IMAGE}
                              alt={first.book.title}
                              onError={handleBookCoverError}
                            />
                          ) : null}
                        </div>
                        <div className="order-card__details">
                          <div className="order-card__title">{first?.book.title || 'Order'}</div>
                          <div className="order-card__author">
                            by {first?.book.author || 'Bookstore'}
                          </div>
                          {first && (
                            <div className="order-card__price">
                              <span className="price price--md">{formatPrice(first.book.price)}</span>
                              {first.book.originalPrice ? (
                                <span className="price-original">
                                  {formatPrice(first.book.originalPrice)}
                                </span>
                              ) : null}
                            </div>
                          )}
                          {order.items.length > 1 && (
                            <div className="order-card__more">
                              + {order.items.length - 1} more item(s)
                            </div>
                          )}
                        </div>
                        <div className="order-card__meta">
                          <span className="order-card__dot" aria-hidden="true" />
                          <span>Order Placed on {placedDate}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </PageLayout>
  );
}
