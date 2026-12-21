import { isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { MessageKey } from '@/i18n/en';

const BY_CODE: Partial<Record<string, MessageKey>> = {
  invalid_credentials: 'auth.error.invalidCredentials',
  email_not_confirmed: 'auth.error.emailNotConfirmed',
  user_already_exists: 'auth.error.userExists',
  email_exists: 'auth.error.userExists',
  weak_password: 'auth.error.weakPassword',
  same_password: 'auth.error.samePassword',
  otp_disabled: 'auth.error.noAccount',
  otp_expired: 'auth.error.linkExpired',
  email_address_invalid: 'auth.error.invalidEmail',
  over_email_send_rate_limit: 'auth.error.emailLimit',
  over_request_rate_limit: 'auth.error.rateLimit',
  signup_disabled: 'auth.error.signupDisabled',
  email_address_not_authorized: 'auth.error.emailSend',
};

/** Map any thrown value from an auth call to a translatable message. */
export function authErrorKey(err: unknown): MessageKey {
  // supabase-js wraps failed fetches (offline, DNS, CORS) in AuthRetryableFetchError.
  // It also uses that error for the server's own 500s (e.g. the confirmation email failing),
  // where saying "check your connection" would send the person the wrong way.
  if (isAuthRetryableFetchError(err) && (err.status ?? 0) >= 500) return 'auth.error.server';
  if (isAuthRetryableFetchError(err) || err instanceof TypeError) return 'error.network';
  if (isAuthError(err)) {
    const byCode = err.code ? BY_CODE[err.code] : undefined;
    if (byCode) return byCode;
    if (err.status === 429) return 'auth.error.rateLimit';
    // The mail service refused or failed: the account can't be confirmed.
    if (/sending .*(email|mail)/i.test(err.message)) return 'auth.error.emailSend';
  }
  return 'error.generic';
}
