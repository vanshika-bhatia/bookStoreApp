
export const SOCIAL_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    'Google sign-in is not configured yet. Add AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET to .env.local, then restart the server.',

  access_denied: 'Sign-in was cancelled.',

  invalid_state: 'Your sign-in session expired. Please try again.',

  oauth_failed:
    "We couldn't complete sign-in with that provider. Please try again.",

  oauth_token_failed:
    'Google did not accept the sign-in request. Check AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET and the registered redirect URI in backend/.env.local.',

  oauth_profile_failed:
    'Google did not return a usable profile for this account. Please try again.',

  oauth_account_failed:
    'We could not save your account after sign-in. Check the backend database connection and try again.',

  oauth_session_failed:
    'We could not create your login session. Check JWT_SECRET in backend/.env.local and try again.',

  unsupported_provider: 'That sign-in provider is not supported.',

  email_missing:
    'That account did not share an email address, so we could not sign you in.',

  email_not_verified:
    'Your email address is not verified with that provider, so we could not link the account.',
};

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  Configuration:
    'Social sign-in is not configured yet. Add the AUTH_* provider credentials to .env.local and restart the server.',

  AccessDenied:
    'Sign-in was cancelled or this account is not allowed.',

  Verification:
    'That sign-in link is no longer valid. Please try again.',

  OAuthAccountNotLinked:
    'An account with this email already exists. Sign in with your password, then link the provider from your profile.',

  OAuthSignin:
    "We couldn't start sign-in with that provider. Please try again.",

  OAuthCallback:
    "We couldn't finish sign-in with that provider. Please try again.",

  Default: 'Social sign-in could not be completed.',
};

export const DEFAULT_NEXT_PATH = '/';
