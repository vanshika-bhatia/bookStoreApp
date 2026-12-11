'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { AuthLayout } from '@/components/AuthLayout';
import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import { useBookStore } from '@/context/BookStoreContext';    // to acess authentication function 

import {
  AUTH_ERROR_MESSAGES,
  DEFAULT_NEXT_PATH,
  SOCIAL_ERROR_MESSAGES,
} from '@/constants/authMessages';

export default function LoginPage() {
  const router = useRouter();


  //find in bookStoreContext
  const { login, verifyEmail } = useBookStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');     //otp

  const [showPassword, setShowPassword] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [loading, setLoading] = useState(false);

  const [error, setError] = useState('');
  const [socialError, setSocialError] = useState('');

  const [nextPath, setNextPath] = useState(DEFAULT_NEXT_PATH);

  // Handle social authentication errors and redirect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const requestedNext = params.get('next');

    if (requestedNext?.startsWith('/') && !requestedNext.startsWith('//')) {
      setNextPath(requestedNext);
    }

    const socialCode = params.get('socialError');
    const authCode = params.get('error');

    if (socialCode) {
      setSocialError(
        SOCIAL_ERROR_MESSAGES[socialCode] ||
          'Social sign-in could not be completed.'
      );
    } else if (authCode) {
      setSocialError(
        AUTH_ERROR_MESSAGES[authCode] || AUTH_ERROR_MESSAGES.Default
      );
    }

    if (socialCode || authCode) {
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

  
  const handleNormalLogin = async () => {
    return await login(email, password);
  };

  // 2. Email Verification
  const handleEmailVerification = async () => {
    return await verifyEmail(email, code);
  };

  // 3. Form Submission Handler
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError('');
    setLoading(true);

    try {
      const result = needsVerification
        ? await handleEmailVerification()
        : await handleNormalLogin();

      if (result.success) {
        router.push(nextPath);
      } else if (
        'requireVerification' in result &&
        result.requireVerification
      ) {
        setNeedsVerification(true);
      } else {
        setError(
          result.error ||
            (needsVerification
              ? 'Verification failed.'
              : 'Login failed.')
        );
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // 4. Login Page UI
  return (
    <AuthLayout mode="login">

      {/* Login and Signup Navigation */}
      <nav className="auth-mode-tabs" aria-label="Account access">
        <h1 aria-current="page">LOGIN</h1>
        <Link href="/signup">SIGNUP</Link>
      </nav>

      {/* Social Login Errors */}
      {socialError && (
        <p className="auth-social-error" role="alert">
          {socialError}
        </p>
      )}

      {/* Normal Login and Email Verification Form */}
      <form
        className="auth-form auth-form--reference login-auth-form"
        onSubmit={submit}
      >
        {/* Email Field */}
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

        {/* Password Field */}
        {!needsVerification && (
          <>
            <div className="field">
              <label htmlFor="login-password">Password</label>

              <div className="auth-password-field">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={
                    showPassword ? 'Hide password' : 'Show password'
                  }
                  aria-pressed={showPassword}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                </button>
              </div>
            </div>

            <Link href="/forgot-password" className="auth-form__forgot">
              Forgot Password?
            </Link>
          </>
        )}

        {/* Email Verification Code */}
        {needsVerification && (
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

        {/* Login and Verification Errors */}
        {error && (
          <p className="auth-error--reference" role="alert">
            {error}
          </p>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          className="btn btn--maroon btn--block auth-form__submit"
          disabled={loading}
        >
          {loading
            ? 'Please wait…'
            : needsVerification
              ? 'Verify Email'
              : 'Login'}
        </button>
      </form>

      {/* 5. Google and Social Login */}
      {!needsVerification && (
        <>
          <div className="auth-divider auth-divider--reference">
            OR
          </div>

          <SocialAuthButtons next={nextPath} />
        </>
      )}

    </AuthLayout>
  );
}
