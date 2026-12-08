'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Spin } from 'antd';
import { useBookStore } from '@/context/BookStoreContext';
import { StoreShell } from '@/components/site/StoreShell';
import { SiteBookCard } from '@/components/site/SiteBookCard';
import { bookService } from '@/services/bookService';
import type { Book } from '@/types';

const PAGE_SIZE = 12;
const PAGE_WINDOW = 4;

export default function HomePage() {
  const { filteredBooks, catalogLoading, filters, setFilters } = useBookStore();
  const [page, setPage] = useState(1);
  const [searchBooks, setSearchBooks] = useState<Book[]>([]);
  const [searchTotal, setSearchTotal] = useState<number | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);          //Points to the bottom element that we observe
  const requestGenerationRef = useRef(0);                         //Identifies the current search request generation      
  const loadingGenerationRef = useRef<number | null>(null);           //Tracks which generation currently has a request running
  const nextSearchPageRef = useRef(1);     //used for infinite scrolling
  const searchHasMoreRef = useRef(false);
  const activeSearchKeyRef = useRef<string | null>(null);
  const searchActive = Boolean(filters.searchQuery.trim());

  const loadSearchPage = useCallback(
    async (pageToLoad: number, generation: number, replace: boolean) => {
      if (
        generation !== requestGenerationRef.current ||
        loadingGenerationRef.current === generation ||
        (!replace && !searchHasMoreRef.current)
      ) {
        return;
      }

      loadingGenerationRef.current = generation;
      setSearchLoading(true);
      setSearchError(null);

      try {
        const result = await bookService.list({
          search: filters.searchQuery.trim(),
          genre: filters.selectedGenre === 'All' ? undefined : filters.selectedGenre,
          sort: filters.sortBy,
          page: pageToLoad,
          limit: PAGE_SIZE,
        });

        if (!result.ok) {
          throw new Error(result.data.error || `Unable to load search results (${result.status}).`);
        }
        if (generation !== requestGenerationRef.current) return;

        const books = result.data.books || [];
        setSearchBooks((previous) => {
          const uniqueBooks = new Map<string, Book>();
          if (!replace) previous.forEach((book) => uniqueBooks.set(book.id, book));
          books.forEach((book) => uniqueBooks.set(book.id, book));
          return Array.from(uniqueBooks.values());
        });
        setSearchTotal(result.data.total ?? null);

        const hasMore =
          typeof result.data.totalPages === 'number' && pageToLoad < result.data.totalPages;
        searchHasMoreRef.current = hasMore;
        setSearchHasMore(hasMore);
        nextSearchPageRef.current = pageToLoad + 1;
      } catch (error) {
        if (generation === requestGenerationRef.current) {
          setSearchError(
            error instanceof Error ? error.message : 'Unable to load search results.'
          );
        }
      } finally {
        if (loadingGenerationRef.current === generation) {
          loadingGenerationRef.current = null;
        }
        if (generation === requestGenerationRef.current) {
          setSearchLoading(false);
        }
      }
    },
    [filters.searchQuery, filters.selectedGenre, filters.sortBy]
  );

  useEffect(() => {
    setPage(1);
  }, [filters.searchQuery, filters.sortBy, filters.selectedGenre]);

  useEffect(() => {
    const searchKey = JSON.stringify([
      filters.searchQuery.trim(),
      filters.selectedGenre,
      filters.sortBy,
    ]);
    if (
      searchActive &&
      activeSearchKeyRef.current === searchKey &&
      loadingGenerationRef.current !== null
    ) {
      return;
    }

    activeSearchKeyRef.current = searchActive ? searchKey : null;
    const generation = ++requestGenerationRef.current;
    nextSearchPageRef.current = 1;
    searchHasMoreRef.current = false;
    setSearchHasMore(false);
    setSearchBooks([]);
    setSearchTotal(null);
    setSearchError(null);

    if (!searchActive) {
      setSearchLoading(false);
      return;
    }

    searchHasMoreRef.current = true;
    void loadSearchPage(1, generation, true);
  }, [searchActive, filters.searchQuery, filters.selectedGenre, filters.sortBy, loadSearchPage]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!searchActive || !searchHasMore || searchError || !sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          void loadSearchPage(nextSearchPageRef.current, requestGenerationRef.current, false);
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadSearchPage, searchActive, searchBooks.length, searchError, searchHasMore]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = filteredBooks.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const visibleBooks = searchActive
    ? searchBooks.filter((book) => book.price <= filters.maxPrice)
    : visible;
  const windowStart = Math.min(
    Math.max(1, safePage),
    Math.max(1, totalPages - PAGE_WINDOW + 1)
  );
  const pageNumbers = Array.from(
    { length: Math.min(PAGE_WINDOW, totalPages) },
    (_, index) => windowStart + index
  );

  return (
    <StoreShell>
      <div className="site-container">
        <div className="home-toolbar">
          <div className="home-toolbar__left">
            <h1 className="home-toolbar__title">Books</h1>
            <span className="home-toolbar__count">
              ({searchActive
                ? `${visibleBooks.length}${searchTotal === null ? '' : ` of ${searchTotal}`} Items`
                : `${filteredBooks.length} Items`})
            </span>
          </div>
          <div className="home-toolbar__right">
            <span>Sort by</span>
            <select
              className="sort-select"
              value={filters.sortBy}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  sortBy: event.target.value as typeof prev.sortBy,
                }))
              }
              aria-label="Sort books"
            >
              <option value="none">relevance</option>
              <option value="price-asc">Price : Low to High</option>
              <option value="price-desc">Price : High to Low</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </div>
        </div>

        {(!searchActive && catalogLoading) ||
        (searchActive && searchLoading && visibleBooks.length === 0) ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '90px 0' }}>
            <Spin size="large" />
          </div>
        ) : visibleBooks.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__title">No books found</div>
            <div className="empty-state__text">Try a different search or filter.</div>
          </div>
        ) : (
          <div className="book-grid book-grid--home">
            {visibleBooks.map((book) => (
              <SiteBookCard key={book.id} book={book} />
            ))}
          </div>
        )}

        {searchActive && (
          <>
            <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
            {searchLoading && visibleBooks.length > 0 && (
              <div aria-live="polite" style={{ display: 'flex', justifyContent: 'center', padding: '24px 0' }}>
                <Spin tip="Loading more books..." />
              </div>
            )}
            {searchError && (
              <Alert
                type="error"
                showIcon
                message={searchError}
                action={
                  <Button
                    size="small"
                    onClick={() =>
                      void loadSearchPage(
                        nextSearchPageRef.current,
                        requestGenerationRef.current,
                        searchBooks.length === 0
                      )
                    }
                    disabled={searchLoading}
                  >
                    Retry
                  </Button>
                }
                style={{ marginTop: 16 }}
              />
            )}
          </>
        )}

        {!searchActive && totalPages > 1 && (
          <nav className="pagination" aria-label="Pagination">
            <button
              type="button"
              className="pagination__btn"
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={safePage === 1}
              aria-label="Previous page"
            >
              ‹
            </button>
            {pageNumbers.map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                className={`pagination__btn ${safePage === pageNumber ? 'is-active' : ''}`}
                onClick={() => setPage(pageNumber)}
              >
                {pageNumber}
              </button>
            ))}
            <button
              type="button"
              className="pagination__btn"
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={safePage === totalPages}
              aria-label="Next page"
            >
              ›
            </button>
          </nav>
        )}
      </div>
    </StoreShell>
  );
}
