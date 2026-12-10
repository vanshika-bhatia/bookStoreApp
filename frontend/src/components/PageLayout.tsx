import React from 'react';
import Link from 'next/link';
import { Header } from './Header';
import { Footer } from './Footer';

export interface Crumb {
  label: string;
  href?: string;
}

export const PageLayout: React.FC<{ crumbs?: Crumb[]; children: React.ReactNode }> = ({
  crumbs = [],
  children,
}) => (
  <div className="app-shell">
    <Header />
    {crumbs.length > 0 && (
      <div className="site-container breadcrumb">
        <Link href="/">Home</Link>
        {crumbs.map((crumb, index) => (
          <React.Fragment key={`${crumb.label}-${index}`}>
            <span>/</span>
            {crumb.href ? (
              <Link href={crumb.href}>{crumb.label}</Link>
            ) : (
              <span className="current">{crumb.label}</span>
            )}
          </React.Fragment>
        ))}
      </div>
    )}
    <main className="app-main">{children}</main>
    <Footer />
  </div>
);
