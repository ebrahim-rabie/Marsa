import { afterEach, describe, expect, it } from 'vitest';
import { isAuthorizedCronRequest } from '@/lib/cron-auth';

describe('isAuthorizedCronRequest', () => {
  const origSecret = process.env.CRON_SECRET;

  afterEach(() => {
    if (origSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origSecret;
  });

  it('accepts valid Bearer token matching CRON_SECRET', () => {
    process.env.CRON_SECRET = 'super-secret-cron-token';
    const headers = new Headers({ authorization: 'Bearer super-secret-cron-token' });
    expect(isAuthorizedCronRequest({ headers })).toBe(true);
  });

  it('rejects missing or mismatched Bearer token when CRON_SECRET is set', () => {
    process.env.CRON_SECRET = 'super-secret-cron-token';
    expect(isAuthorizedCronRequest({ headers: new Headers() })).toBe(false);
    expect(
      isAuthorizedCronRequest({
        headers: new Headers({ authorization: 'Bearer wrong-token' }),
      })
    ).toBe(false);
    expect(
      isAuthorizedCronRequest({
        headers: new Headers({ authorization: 'Basic super-secret-cron-token' }),
      })
    ).toBe(false);
  });

  it('allows local non-production requests when CRON_SECRET is unset', () => {
    delete process.env.CRON_SECRET;
    expect(isAuthorizedCronRequest({ headers: new Headers() })).toBe(true);
  });
});
