import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkRateLimit,
  getClientIpFromHeaders,
  resetRateLimitStore,
} from '@/lib/rate-limit';
import { redactSensitive } from '@/lib/logger';

describe('Sliding-window rate limiter', () => {
  beforeEach(() => {
    resetRateLimitStore();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it('allows requests up to the limit and blocks subsequent calls within the window', async () => {
    const baseNow = 1_700_000_000_000;
    const windowMs = 60_000;

    const r1 = await checkRateLimit({ key: 'rfq:1.2.3.4', limit: 3, windowMs, nowMs: baseNow });
    const r2 = await checkRateLimit({ key: 'rfq:1.2.3.4', limit: 3, windowMs, nowMs: baseNow + 1000 });
    const r3 = await checkRateLimit({ key: 'rfq:1.2.3.4', limit: 3, windowMs, nowMs: baseNow + 2000 });
    const r4 = await checkRateLimit({ key: 'rfq:1.2.3.4', limit: 3, windowMs, nowMs: baseNow + 3000 });

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);
    expect(r1.backend).toBe('memory');

    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);

    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    expect(r4.allowed).toBe(false);
    expect(r4.remaining).toBe(0);
    expect(r4.retryAfterSeconds).toBeGreaterThanOrEqual(57);
  });

  it('recovers automatically once the sliding window expires', async () => {
    const baseNow = 1_700_000_000_000;
    const windowMs = 10_000;

    await checkRateLimit({ key: 'auth:5.5.5.5', limit: 2, windowMs, nowMs: baseNow });
    await checkRateLimit({ key: 'auth:5.5.5.5', limit: 2, windowMs, nowMs: baseNow + 500 });
    const blocked = await checkRateLimit({
      key: 'auth:5.5.5.5',
      limit: 2,
      windowMs,
      nowMs: baseNow + 1000,
    });
    expect(blocked.allowed).toBe(false);

    // Advance past windowMs from first timestamp
    const recovered = await checkRateLimit({
      key: 'auth:5.5.5.5',
      limit: 2,
      windowMs,
      nowMs: baseNow + 10_001,
    });
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(0);
  });

  it('isolates rate-limit buckets across distinct keys', async () => {
    const baseNow = 1_700_000_000_000;
    await checkRateLimit({ key: 'upload:10.0.0.1', limit: 1, windowMs: 60_000, nowMs: baseNow });
    const blockedA = await checkRateLimit({
      key: 'upload:10.0.0.1',
      limit: 1,
      windowMs: 60_000,
      nowMs: baseNow + 100,
    });
    const allowedB = await checkRateLimit({
      key: 'upload:10.0.0.2',
      limit: 1,
      windowMs: 60_000,
      nowMs: baseNow + 100,
    });

    expect(blockedA.allowed).toBe(false);
    expect(allowedB.allowed).toBe(true);
  });

  it('extracts client IP safely from proxy headers', () => {
    const h1 = new Headers({ 'x-forwarded-for': '41.33.10.2, 10.0.0.1' });
    expect(getClientIpFromHeaders(h1)).toBe('41.33.10.2');

    const h2 = new Headers({ 'x-real-ip': '197.55.12.9' });
    expect(getClientIpFromHeaders(h2)).toBe('197.55.12.9');

    const h3 = new Headers({ 'cf-connecting-ip': '156.200.1.8' });
    expect(getClientIpFromHeaders(h3)).toBe('156.200.1.8');

    const h4 = new Headers();
    expect(getClientIpFromHeaders(h4)).toBe('unknown');
  });

  it('redacts sensitive secrets in structured log context', () => {
    const sanitized = redactSensitive({
      orderNumber: 'ORD-0042',
      password: 'super-secret-password',
      nested: {
        hmac: 'abcdef',
        apiKey: 'sk-1234',
        safeField: 'visible',
      },
    });

    expect(sanitized.orderNumber).toBe('ORD-0042');
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.nested.hmac).toBe('[REDACTED]');
    expect(sanitized.nested.apiKey).toBe('[REDACTED]');
    expect(sanitized.nested.safeField).toBe('visible');
  });
});
