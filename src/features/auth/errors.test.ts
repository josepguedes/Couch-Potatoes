import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { authErrorKey } from './errors';

describe('authErrorKey', () => {
  it('maps known codes', () => {
    expect(authErrorKey(new AuthApiError('x', 400, 'invalid_credentials'))).toBe(
      'auth.error.invalidCredentials',
    );
    expect(authErrorKey(new AuthApiError('x', 422, 'user_already_exists'))).toBe(
      'auth.error.userExists',
    );
  });

  it('maps 429 without a code to rate limit', () => {
    expect(authErrorKey(new AuthApiError('x', 429, undefined))).toBe('auth.error.rateLimit');
  });

  it('maps fetch failures to network and anything else to generic', () => {
    expect(authErrorKey(new TypeError('Failed to fetch'))).toBe('error.network');
    expect(authErrorKey(new AuthRetryableFetchError('Failed to fetch', 0))).toBe('error.network');
    expect(authErrorKey(new Error('boom'))).toBe('error.generic');
    expect(authErrorKey(new AuthApiError('x', 500, 'unexpected_failure'))).toBe('error.generic');
  });
});
