
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { AuthLayout } from '@/components/site/AuthLayout';
import { SocialAuthButtons } from '@/components/site/SocialAuthButtons';
import { useBookStore } from '@/context/BookStoreContext';

import {
  SOCIAL_ERROR_MESSAGES,
  AUTH_ERROR_MESSAGES,
  DEFAULT_NEXT_PATH,
} from '@/constants/authMessages';

export default function LoginPage() {
  const router = useRouter();

  const { login, verifyEmail } = useBookStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');

  const [needsVerify, setNeedsVerify] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const [socialError, setSocialError] = useState('');

  const [nextPath, setNextPath] = useState(DEFAULT_NEXT_PATH);

  // Handle social authentication errors and redirect destination
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    // Preserve same-origin destination
    const requestedNext = params.get('next');

    if (
      requestedNext &&
      requestedNext.startsWith('/') &&
      !requestedNext.startsWith('//')
    ) {
      setNextPath(requestedNext);
    }

    const socialCode = params.get('socialError');
    const authError = params.get('error');

    // Handle custom social authentication errors
    if (socialCode) {
      setSocialError(
        SOCIAL_ERROR_MESSAGES[socialCode] ||
          'Social sign-in could not be completed.'
      );
    } 
    // Handle Auth.js errors
    else if (authError) {
      setSocialError(
        AUTH_ERROR_MESSAGES[authError] ||
          AUTH_ERROR_MESSAGES.Default
      );
    }

    // Remove error parameters from URL
    if (socialCode || authError) {
      params.delete('socialError');
      params.delete('error');

      const query = params.toString();

      window.history.replaceState(
        {},
        '',
        `/login${query ? `?${query}` : ''}`
      );
    }
  }, []);

  // Handle login and email verification
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    setError('');
    setLoading(true);

    try {
      // Email verification flow
      if (needsVerify) {
        const result = await verifyEmail(email, code);

        if (result.success) {
          router.push(nextPath);
        } else {
          setError(result.error || 'Verification failed.');
        }

        return;
      }

      // Normal login flow
      const result = await login(email, password);

      if (result.success) {
        router.push(nextPath);
      } else if (result.requireVerification) {
        setNeedsVerify(true);
      } else {
        setError(result.error || 'Login failed.');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout mode="login">
      <header>
        <nav className="auth-mode-tabs" aria-label="Account access">
          <h1 aria-current="page">LOGIN</h1>

          <Link href="/signup">SIGNUP</Link>
        </nav>
      </header>

      {socialError && (
        <p className="auth-social-error" role="alert">
          {socialError}
        </p>
      )}

      <form
        className="auth-form auth-form--reference login-auth-form"
        onSubmit={submit}
      >
        {/* Email field */}
        <div className="field">
          <label htmlFor="login-email">Email Id</label>

          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
          />
        </div>

        {/* Password field */}
        <div className="field">
          <label htmlFor="login-password">Password</label>

          <div className="auth-password-field">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required={!needsVerify}
            />

            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Email verification field */}
        {needsVerify && (
          <div className="field">
            <label htmlFor="login-code">Verification code</label>

            <input
              id="login-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="6-digit code"
              required
            />
          </div>
        )}

        <Link href="/forgot-password" className="auth-form__forgot">
          Forgot Password?
        </Link>

        {/* Login errors */}
        {error && (
          <p className="auth-error--reference" role="alert">
            {error}
          </p>
        )}

        {/* Submit button */}
        <button
          type="submit"
          className="btn btn--maroon btn--block auth-form__submit"
          disabled={loading}
        >
          {loading
            ? 'Please wait…'
            : needsVerify
              ? 'Verify Email'
              : 'Login'}
        </button>
      </form>

      <div className="auth-divider auth-divider--reference">
        OR
      </div>

      <SocialAuthButtons next={nextPath} />
    </AuthLayout>
  );
}
