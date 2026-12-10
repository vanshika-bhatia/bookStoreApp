'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useBookStore } from '@/context/BookStoreContext';
import { PageLayout } from '@/components/PageLayout';
import { AdminPanel } from '@/components/AdminPanel';

export default function AdminPage() {
  const router = useRouter();
  const { user, authReady } = useBookStore();

  useEffect(() => {
    if (authReady && !user) router.replace('/login');
  }, [authReady, user, router]);

  if (!authReady || !user) return null;

  if (user.role !== 'admin') {
    return (
      <PageLayout crumbs={[{ label: 'Admin' }]}>
        <div className="site-container empty-state">
          <div className="empty-state__title">Administrator access only</div>
          <div className="empty-state__text">Sign in with an admin account to manage the store.</div>
          <Link href="/" className="btn btn--maroon">
            Back to store
          </Link>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout crumbs={[{ label: 'Admin Dashboard' }]}>
      <div className="site-container admin-page">
        <AdminPanel />
      </div>
    </PageLayout>
  );
}
