import crypto from 'crypto';

/**
 * Verifies Authorization: Bearer <CRON_SECRET> using constant-time comparison.
 * Fails closed in production when CRON_SECRET is unset; allows unauthenticated
 * invocation only in local non-production development when CRON_SECRET is absent.
 */
export function isAuthorizedCronRequest(request: Pick<Request, 'headers'>): boolean {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    return process.env.NODE_ENV !== 'production';
  }

  const authHeader = request.headers.get('authorization') || '';
  const expectedHeader = `Bearer ${expectedSecret}`;

  const a = Buffer.from(authHeader);
  const b = Buffer.from(expectedHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
