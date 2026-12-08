'use client';

import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { message } from 'antd';
import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { StoreShell } from '@/components/site/StoreShell';
import {
  FALLBACK_IMAGE,
  formatPrice,
  handleBookCoverError,
} from '@/components/site/SiteBookCard';
import { useBookStore } from '@/context/BookStoreContext';
import {
  sharedCartService,
  SharedCart,
} from '@/services/sharedCartService';

export default function SharedCartPage() {
  const router = useRouter();
  const { user, authReady } = useBookStore();
  const [carts, setCarts] = useState<SharedCart[]>([]);                       //	User ke accessible saare shared carts
  const [activeCartId, setActiveCartId] = useState('');                      //Currently selected cart ki ID
  const [activeCart, setActiveCart] = useState<SharedCart | null>(null);     //	Currently selected cart ka complete data
  const [initialLoading, setInitialLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [actionError, setActionError] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [busyBookId, setBusyBookId] = useState('');
  const [addressId, setAddressId] = useState('');

  const address = useMemo(() => {
    const addresses = user?.addresses || [];
    return addresses.find((item) => item.id === addressId) || addresses[0];
  }, [addressId, user]);


  //chck authentication ready hai ya nhi
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setInitialLoading(false);
      return;
    }

    let active = true;
    setInitialLoading(true);
    void sharedCartService.list()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          throw new Error(result.data.error || `Unable to load shared carts (${result.status}).`);
        }
        const nextCarts = result.data.carts || [];
        setCarts(nextCarts);
        setActiveCartId((current) =>
          current && nextCarts.some((cart) => cart.id === current)
            ? current
            : nextCarts[0]?.id || ''
        );
        setActionError('');
      })
      .catch((error: unknown) => {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to load shared carts.');
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authReady, user]);



  //polling logic
  useEffect(() => {
    //If there is no selected cart or no logged-in user there is nothing to refresh
    if (!activeCartId || !user) {
      setActiveCart(null);
      return;
    }

    let active = true;
    //Create the refresh function and fetch the latest data for the selected cart
    const refresh = async () => {
      try {
        const result = await sharedCartService.get(activeCartId);
        if (!active) return;
        if (!result.ok || !result.data.cart) {
          throw new Error(result.data.error || `Unable to refresh shared cart (${result.status}).`);
        }
        setActiveCart(result.data.cart);     //update react state
        setCarts((previous) =>     //Update the carts list too
          previous.map((cart) => cart.id === result.data.cart!.id ? result.data.cart! : cart)
        );
        setActionError('');
      } catch (error) {
        if (active) setActionError(error instanceof Error ? error.message : 'Unable to refresh shared cart.');
      }
    };

    void refresh();      //calls the function immediately, without waiting for the first 3 seconds
    const intervalId = window.setInterval(() => void refresh(), 3000);
    return () => {
      active = false;
      window.clearInterval(intervalId);     //stops the old polling interval
    };
  }, [activeCartId, user]);

  const applyCartResponse = (cart: SharedCart | undefined) => {
    if (!cart) return;
    setActiveCart(cart);
    setCarts((previous) => {
      const exists = previous.some((item) => item.id === cart.id);
      return exists
        ? previous.map((item) => item.id === cart.id ? cart : item)
        : [cart, ...previous];
    });
  };

  const handleCreateCart = async () => {
    setWorking(true);
    setActionError('');
    try {
      const result = await sharedCartService.create();
      if (!result.ok || !result.data.cart) {
        throw new Error(result.data.error || `Unable to create shared cart (${result.status}).`);
      }
      applyCartResponse(result.data.cart);
      setActiveCartId(result.data.cart.id);
      message.success('Shared cart created.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to create shared cart.');
    } finally {
      setWorking(false);
    }
  };

  const handleAddMember = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeCart) return;
    setWorking(true);
    setActionError('');
    try {
      const result = await sharedCartService.addMember(activeCart.id, memberEmail);
      if (!result.ok || !result.data.cart) {
        throw new Error(result.data.error || `Unable to add member (${result.status}).`);
      }
      applyCartResponse(result.data.cart);
      setMemberEmail('');
      message.success('Member added to the shared cart.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to add member.');
    } finally {
      setWorking(false);
    }
  };

  const handleQuantity = async (bookId: string, quantity: number) => {
    if (!activeCart) return;
    setBusyBookId(bookId);
    setActionError('');
    try {
      const result = quantity < 1
        ? await sharedCartService.removeBook(activeCart.id, bookId)
        : await sharedCartService.updateQuantity(activeCart.id, bookId, quantity);
      if (!result.ok || !result.data.cart) {
        throw new Error(result.data.error || `Unable to update shared cart (${result.status}).`);
      }
      applyCartResponse(result.data.cart);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Unable to update shared cart.');
    } finally {
      setBusyBookId('');
    }
  };

  const handleCheckout = async () => {
    if (!activeCart || !address) {
      setActionError('Add a delivery address to your account before checkout.');
      return;
    }
    setWorking(true);
    setActionError('');
    try {
      const shippingAddress = [
        address.address,
        address.locality,
        address.city,
        address.state,
        address.pincode,
      ].filter(Boolean).join(', ');
      const result = await sharedCartService.checkout(activeCart.id, shippingAddress);
      if (!result.ok || !result.data.order) {
        throw new Error(result.data.error || `Checkout failed (${result.status}).`);
      }
      applyCartResponse(result.data.cart);
      message.success('Shared cart checked out successfully.');
      router.push(`/order-success?order=${encodeURIComponent(result.data.order.id)}`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Checkout failed.');
    } finally {
      setWorking(false);
    }
  };

  if (!authReady || initialLoading) {
    return (
      <StoreShell crumbs={[{ label: 'Shared cart' }]}>
        <div className="site-container cart-page"><p role="status">Loading shared carts...</p></div>
      </StoreShell>
    );
  }

  if (!user) {
    return (
      <StoreShell crumbs={[{ label: 'Shared cart' }]}>
        <div className="site-container cart-page">
          <div className="empty-state">
            <div className="empty-state__title">Sign in to use shared carts</div>
            <Link href="/login" className="btn btn--maroon">Login / Signup</Link>
          </div>
        </div>
      </StoreShell>
    );
  }

  const isOwner = activeCart?.ownerId === user.id;
  const cartTotal = activeCart?.items.reduce(
    (total, item) => total + (item.book?.price || 0) * item.quantity,
    0
  ) || 0;

  return (
    <StoreShell crumbs={[{ label: 'Shared cart' }]}>
      <div className="site-container cart-page">
        <div className="cart-page__content">
          <section className="cart-panel shared-cart-panel">
            <div className="cart-panel__header">
              <div>
                <h1 className="cart-head__title">Shared carts</h1>
                <p className="shared-cart-subtitle">Shop together and keep everyone’s cart in sync.</p>
              </div>
              <button
                type="button"
                className="btn btn--maroon"
                onClick={handleCreateCart}
                disabled={working}
              >
                {working ? 'Please wait...' : 'Create shared cart'}
              </button>
            </div>
            {carts.length > 0 && (
              <label className="field shared-cart-selector">
                <span>Choose a shared cart</span>
                <select
                  value={activeCartId}
                  onChange={(event) => {
                    setActiveCartId(event.target.value);
                    setActiveCart(null);
                    setActionError('');
                  }}
                >
                  {carts.map((cart) => (
                    <option key={cart.id} value={cart.id}>
                      {cart.ownerId === user.id ? 'Owned by you' : `Owned by ${cart.owner.name}`} · {cart.id.slice(-6)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {actionError && <p role="alert" style={{ color: '#b42318' }}>{actionError}</p>}
            {!activeCartId && (
              <p className="empty-state__text">
                Create a shared cart or ask a cart owner to add your account.
              </p>
            )}
            {activeCart && (
              <>
                <div className="shared-cart-overview">
                  <div className="shared-cart-overview__item">
                    <span className="shared-cart-overview__label">Cart owner</span>
                    <strong className="shared-cart-overview__value">{activeCart.owner.name}</strong>
                    <span className="shared-cart-overview__meta">{activeCart.owner.email}</span>
                  </div>
                  <div className="shared-cart-overview__item">
                    <span className="shared-cart-overview__label">Members</span>
                    <div className="shared-cart-members">
                      {activeCart.members.length ? activeCart.members.map((member) => (
                        <span className="shared-cart-member" key={member.id}>{member.name}</span>
                      )) : (
                        <span className="shared-cart-overview__meta">No members added yet</span>
                      )}
                    </div>
                  </div>
                </div>
                {isOwner && (
                  <form className="shared-cart-member-form" onSubmit={handleAddMember}>
                    <label className="field">
                      <span>Add a registered user by email</span>
                      <input
                        type="email"
                        required
                        value={memberEmail}
                        onChange={(event) => setMemberEmail(event.target.value)}
                        placeholder="reader@example.com"
                      />
                    </label>
                    <button type="submit" className="btn btn--outline" disabled={working}>
                      {working ? 'Adding...' : 'Add member'}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>

          {activeCart && (
            <>
              <section className="cart-panel">
                <div className="cart-panel__header">
                  <h2 className="cart-head__title">Books ({activeCart.items.length})</h2>
                </div>
                {activeCart.items.length === 0 ? (
                  <p className="empty-state__text">No books in this shared cart yet.</p>
                ) : activeCart.items.map((item) => (
                  <div className="cart-item" key={item.bookId}>
                    {item.book ? (
                      <Link href={`/books/${item.bookId}`} className="cart-item__thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.book.coverImage || FALLBACK_IMAGE}
                          alt={item.book.title}
                          onError={handleBookCoverError}
                        />
                      </Link>
                    ) : <div className="cart-item__thumb">Unavailable</div>}
                    <div>
                      <div className="cart-item__title">{item.book?.title || 'Book unavailable'}</div>
                      {item.book && <div className="cart-item__author">by {item.book.author}</div>}
                      <div className="cart-item__price-row">
                        {item.book && <span className="price price--md">{formatPrice(item.book.price)}</span>}
                      </div>
                      <div className="cart-item__controls">
                        <div className="qty-stepper" style={{ height: 32 }}>
                          <button
                            type="button"
                            onClick={() => void handleQuantity(item.bookId, item.quantity - 1)}
                            disabled={busyBookId === item.bookId}
                            aria-label="Decrease quantity"
                          ><MinusOutlined /></button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => void handleQuantity(item.bookId, item.quantity + 1)}
                            disabled={busyBookId === item.bookId || !item.book || item.quantity >= item.book.stock}
                            aria-label="Increase quantity"
                          ><PlusOutlined /></button>
                        </div>
                        <span className="cart-item__author">Added by {item.addedBy.name}</span>
                        <button
                          type="button"
                          className="cart-item__remove"
                          onClick={() => void handleQuantity(item.bookId, 0)}
                          disabled={busyBookId === item.bookId}
                        >Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
                <div className="order-summary">
                  <div className="order-summary__row order-summary__row--total">
                    <span>Total</span><span>{formatPrice(cartTotal)}</span>
                  </div>
                </div>
              </section>

              {isOwner && (
                <section className="cart-panel">
                  <h2 className="cart-section-title">Checkout</h2>
                  {user.addresses?.length ? (
                    <label className="field">
                      <span>Delivery address</span>
                      <select
                        value={address?.id || ''}
                        onChange={(event) => setAddressId(event.target.value)}
                      >
                        {user.addresses.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.city || item.locality || item.type} — {item.address}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="empty-state__text">
                      Add a delivery address in your profile before checkout. <Link href="/profile">Manage profile</Link>
                    </p>
                  )}
                  <div className="cart-actions">
                    <button
                      type="button"
                      className="btn btn--blue"
                      onClick={() => void handleCheckout()}
                      disabled={working || activeCart.items.length === 0 || !address}
                    >{working ? 'Checking out...' : 'Checkout shared cart'}</button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </StoreShell>
  );
}
