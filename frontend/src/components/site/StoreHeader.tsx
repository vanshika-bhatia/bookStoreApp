'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Dropdown, MenuProps, Spin } from 'antd';
import {
  SearchOutlined,
  ShoppingCartOutlined,
  UserOutlined,
  HeartOutlined,
  ProfileOutlined,
  ShoppingOutlined,
  LogoutOutlined,
  DashboardOutlined,
  DesktopOutlined,
  MoonOutlined,
  SunOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { useBookStore } from '@/context/BookStoreContext';
import { useTheme } from '@/context/ThemeContext';
import { bookService } from '@/services/bookService';
import { useDebounce } from '@/hooks/useDebounce';
import type { Book } from '@/types';

export const StoreHeader: React.FC = () => {
  const router = useRouter();
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const suggestionsListRef = useRef<HTMLDivElement>(null);
  const suggestionsEndRef = useRef<HTMLDivElement>(null);
  const requestControllerRef = useRef<AbortController | null>(null);
  const suggestionsLoadingRef = useRef(false);
  const suggestionsHasMoreRef = useRef(false);
  const suggestionsPageRef = useRef(1);
  const suggestionsQueryRef = useRef('');
  const {
    user,
    cartCount,
    filters,
    setFilters,
    logout,
  } = useBookStore();
  const { mode, setMode } = useTheme();
  const [query, setQuery] = useState(filters.searchQuery);
  const [suggestions, setSuggestions] = useState<Book[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [suggestionsTotal, setSuggestionsTotal] = useState<number | null>(null);
  const [suggestionsHasMore, setSuggestionsHasMore] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [queryVersion, setQueryVersion] = useState(0);
  const normalizedQuery = query.trim();
  const searchInput = useMemo(
    () => ({ query: normalizedQuery, version: queryVersion }),
    [normalizedQuery, queryVersion]
  );
  const debouncedSearch = useDebounce(searchInput, 400);
  const showSuggestions = suggestionsOpen && Boolean(normalizedQuery);
  const suggestionsPending =
    normalizedQuery !== debouncedSearch.query || queryVersion !== debouncedSearch.version;

  const loadSuggestionsPage = useCallback(
    async (searchTerm: string, page: number, replace: boolean, signal: AbortSignal) => {
      if (suggestionsLoadingRef.current || signal.aborted) return;

      suggestionsLoadingRef.current = true;
      setSuggestionsLoading(true);
      setSuggestionsError(null);

      try {
        const result = await bookService.suggestions(searchTerm, page, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          throw new Error(
            result.data.error || `Unable to load suggestions (${result.status}).`
          );
        }

        const books = result.data.books || [];
        setSuggestions((previous) => {
          const uniqueBooks = new Map<string, Book>();
          if (!replace) previous.forEach((book) => uniqueBooks.set(book.id, book));
          books.forEach((book) => uniqueBooks.set(book.id, book));
          return Array.from(uniqueBooks.values());
        });
        setSuggestionsTotal(result.data.total ?? null);
        suggestionsPageRef.current = page;
        const hasMore =
          typeof result.data.totalPages === 'number' && page < result.data.totalPages;
        suggestionsHasMoreRef.current = hasMore;
        setSuggestionsHasMore(hasMore);
      } catch (error: unknown) {
        if (signal.aborted) return;
        setSuggestionsError(
          error instanceof Error ? error.message : 'Unable to load suggestions.'
        );
      } finally {
        if (!signal.aborted) {
          suggestionsLoadingRef.current = false;
          setSuggestionsLoading(false);
        }
      }
    },
    []
  );

  const loadMoreSuggestions = useCallback(() => {
    const controller = requestControllerRef.current;
    if (
      !controller ||
      suggestionsLoadingRef.current ||
      !suggestionsHasMoreRef.current
    ) {
      return;
    }

    void loadSuggestionsPage(
      suggestionsQueryRef.current,
      suggestionsPageRef.current + 1,
      false,
      controller.signal
    );
  }, [loadSuggestionsPage]);

  useEffect(() => {
    const searchTerm = debouncedSearch.query;
    requestControllerRef.current?.abort();
    suggestionsLoadingRef.current = false;
    suggestionsHasMoreRef.current = false;
    suggestionsPageRef.current = 1;
    suggestionsQueryRef.current = searchTerm;
    setSuggestions([]);
    setSuggestionsLoading(false);
    setSuggestionsError(null);
    setSuggestionsTotal(null);
    setSuggestionsHasMore(false);

    if (!searchTerm) return;

    const controller = new AbortController();
    requestControllerRef.current = controller;
    void loadSuggestionsPage(searchTerm, 1, true, controller.signal);

    return () => {
      controller.abort();
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
      }
    };
  }, [debouncedSearch, loadSuggestionsPage]);

  useEffect(() => {
    const list = suggestionsListRef.current;
    const sentinel = suggestionsEndRef.current;
    if (
      !list ||
      !sentinel ||
      !suggestionsHasMore ||
      suggestionsError ||
      suggestionsPending
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) loadMoreSuggestions();
      },
      { root: list, rootMargin: '80px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    loadMoreSuggestions,
    suggestions.length,
    suggestionsError,
    suggestionsHasMore,
    suggestionsPending,
  ]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !searchContainerRef.current?.contains(event.target)
      ) {
        setSuggestionsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const themeItems: MenuProps['items'] = [
    { key: 'system', icon: <DesktopOutlined />, label: 'Use system setting' },
    { key: 'light', icon: <SunOutlined />, label: 'Light' },
    { key: 'dark', icon: <MoonOutlined />, label: 'Dark' },
  ];

  const handleThemeChange: MenuProps['onClick'] = ({ key }) => {
    if (key === 'system' || key === 'light' || key === 'dark') {
      setMode(key);
    }
  };

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, searchQuery: query }));
    if (window.location.pathname !== '/') router.push('/');
  };

  const handleSuggestionSelect = (book: Book) => {
    requestControllerRef.current?.abort();
    setSuggestionsOpen(false);
    router.push(`/books/${encodeURIComponent(book.id)}`);
  };

  const menuItems = user
    ? [
        {
          key: 'hello',
          label: <div className="account-menu__hello">Hello {user.name.split(' ')[0]},</div>,
        },
        { key: 'profile', icon: <ProfileOutlined />, label: 'Profile' },
        { key: 'orders', icon: <ShoppingOutlined />, label: 'My Orders' },
        { key: 'shared-cart', icon: <ShareAltOutlined />, label: 'Shared carts' },
        { key: 'wishlist', icon: <HeartOutlined />, label: 'Wishlist' },
        ...(user.role === 'admin'
          ? [{ key: 'admin', icon: <DashboardOutlined />, label: 'Admin Dashboard' }]
          : []),
        { key: 'logout', icon: <LogoutOutlined />, label: 'Logout', danger: true },
      ]
    : [
        {
          key: 'hello',
          label: <div className="account-menu__hello">Welcome</div>,
        },
        {
          key: 'signin',
          label: <div style={{ padding: '2px 14px 6px', fontSize: 11, color: '#878787' }}>To access account and manage orders</div>,
        },
        { key: 'login', icon: <UserOutlined />, label: 'Login / Signup' },
        { key: 'wishlist', icon: <HeartOutlined />, label: 'Wishlist' },
      ];

  const handleMenuClick = async ({ key }: { key: string }) => {
    if (key === 'logout') {
      await logout();
      router.push('/');
      return;
    }
    if (key === 'login' || key === 'signin') router.push('/login');
    if (key === 'profile') router.push('/profile');
    if (key === 'orders') router.push('/orders');
    if (key === 'shared-cart') router.push('/shared-cart');
    if (key === 'wishlist') router.push('/wishlist');
    if (key === 'admin') router.push('/admin');
  };

  return (
    <header className="store-header">
      <div className="site-container store-header__inner">
        <Link href="/" className="brand" aria-label="Bookstore home">
          <span className="brand__icon" aria-hidden="true">
            <Image src="/book-logo.png" alt="" width={32} height={24} />
          </span>
          Bookstore
        </Link>

        <div className="header-search-container" ref={searchContainerRef}>
          <form className="header-search" onSubmit={submitSearch}>
            <SearchOutlined />
            <input
              value={query}
              onChange={(event) => {
                const nextQuery = event.target.value;
                const nextSearchTerm = nextQuery.trim();
                if (nextSearchTerm !== query.trim()) {
                  setQueryVersion((version) => version + 1);
                  setSuggestionsError(null);
                  if (!nextSearchTerm) {
                    requestControllerRef.current?.abort();
                    setSuggestions([]);
                    setSuggestionsLoading(false);
                  }
                }
                setQuery(nextQuery);
                setSuggestionsOpen(Boolean(nextSearchTerm));
              }}
              onFocus={() => setSuggestionsOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setSuggestionsOpen(false);
              }}
              placeholder="Search ..."
              aria-label="Search books"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions}
              aria-controls="book-search-suggestions"
            />
          </form>
          {showSuggestions && (
            <div
              id="book-search-suggestions"
              className="search-suggestions"
              ref={suggestionsListRef}
              role="listbox"
              aria-label="Book suggestions"
              aria-busy={suggestionsLoading || suggestionsPending}
            >
              {((suggestionsLoading && suggestions.length === 0) || suggestionsPending) && (
                <div className="search-suggestions__status" role="status">
                  <Spin size="small" />
                  <span>Searching books...</span>
                </div>
              )}
              {suggestions.length === 0 && !suggestionsError && !suggestionsLoading && !suggestionsPending && (
                <div className="search-suggestions__status" role="status">
                  No suggestions found
                </div>
              )}
              {!suggestionsPending && suggestions.map((book) => (
                  <button
                    key={book.id}
                    type="button"
                    className="search-suggestion"
                    role="option"
                    aria-selected="false"
                    onClick={() => handleSuggestionSelect(book)}
                  >
                    <span className="search-suggestion__cover">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={book.coverImage || '/images/book-placeholder.png'}
                        alt=""
                        onError={(event) => {
                          event.currentTarget.src = '/images/book-placeholder.png';
                        }}
                      />
                    </span>
                    <span className="search-suggestion__details">
                      <span className="search-suggestion__title">{book.title}</span>
                      <span className="search-suggestion__author">{book.author}</span>
                    </span>
                  </button>
              ))}
              {suggestionsError && (
                <div className="search-suggestions__status search-suggestions__status--error" role="status">
                  {suggestionsError}
                </div>
              )}
              {!suggestionsPending && suggestions.length > 0 && (
                <div className="search-suggestions__status" role="status">
                  {suggestionsLoading ? (
                    <>
                      <Spin size="small" />
                      <span>Loading more books...</span>
                    </>
                  ) : suggestionsHasMore ? (
                    `${suggestions.length} of ${suggestionsTotal?.toLocaleString() ?? 'many'} matching books · scroll for more`
                  ) : (
                    `All ${suggestions.length} matching books shown`
                  )}
                </div>
              )}
              {suggestionsHasMore && !suggestionsError && !suggestionsPending && (
                <div ref={suggestionsEndRef} aria-hidden="true" style={{ height: 1 }} />
              )}
            </div>
          )}
        </div>

        <div className="header-actions">
          <Dropdown
            menu={{ items: themeItems, onClick: handleThemeChange, selectedKeys: [mode] }}
            trigger={['click']}
          >
            <button
              type="button"
              className="header-action"
              aria-label={`Color theme: ${mode}`}
              title={`Color theme: ${mode}`}
            >
              {mode === 'dark' ? <MoonOutlined /> : mode === 'light' ? <SunOutlined /> : <DesktopOutlined />}
              <span>Theme</span>
            </button>
          </Dropdown>

          <Dropdown menu={{ items: menuItems, onClick: handleMenuClick }} trigger={['click']}>
            <button type="button" className="header-action" aria-label="Account menu">
              <UserOutlined />
              <span>{user ? user.name.split(' ')[0] : 'Profile'}</span>
            </button>
          </Dropdown>

          <Link href="/shared-cart" className="header-action" aria-label="Shared cart" title="Shared cart">
            <ShareAltOutlined />
            <span>Shared Cart</span>
          </Link>

          <Link href="/cart" className="header-action" aria-label="Cart">
            <ShoppingCartOutlined />
            <span>Cart</span>
            {cartCount > 0 && <em className="header-action__badge">{cartCount}</em>}
          </Link>
        </div>
      </div>
    </header>
  );
};
