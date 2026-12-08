export interface RateLimitOptions {
  /** Logical identifier including route/scope + client IP or user ID */
  key: string;
  /** Maximum number of allowed requests inside the sliding window */
  limit: number;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Optional clock override (primarily for deterministic unit testing) */
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  backend: 'upstash' | 'memory';
}

const memoryBuckets = new Map<string, number[]>();
const MAX_MEMORY_KEYS = 5000;

export function resetRateLimitStore(): void {
  memoryBuckets.clear();
}

export function getClientIpFromHeaders(
  headerSource: Pick<Headers, 'get'>
): string {
  const xff = headerSource.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = headerSource.get('x-real-ip')?.trim();
  if (realIp) return realIp;

  const cfIp = headerSource.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  return 'unknown';
}

function checkMemorySlidingWindow(options: RateLimitOptions): RateLimitResult {
  const now = options.nowMs ?? Date.now();
  const windowStart = now - options.windowMs;

  // Bounded eviction to prevent unbounded memory growth under DDoS
  if (memoryBuckets.size >= MAX_MEMORY_KEYS && !memoryBuckets.has(options.key)) {
    for (const [bucketKey, timestamps] of memoryBuckets.entries()) {
      const fresh = timestamps.filter((t) => t > windowStart);
      if (fresh.length === 0) {
        memoryBuckets.delete(bucketKey);
      } else {
        memoryBuckets.set(bucketKey, fresh);
      }
      if (memoryBuckets.size < MAX_MEMORY_KEYS) break;
    }
  }

  const existing = memoryBuckets.get(options.key) || [];
  const active = existing.filter((t) => t > windowStart);

  if (active.length >= options.limit) {
    const oldest = active[0] ?? now;
    const resetAt = oldest + options.windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    memoryBuckets.set(options.key, active);
    return {
      allowed: false,
      limit: options.limit,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
      backend: 'memory',
    };
  }

  active.push(now);
  memoryBuckets.set(options.key, active);

  const resetAt = (active[0] ?? now) + options.windowMs;
  return {
    allowed: true,
    limit: options.limit,
    remaining: Math.max(0, options.limit - active.length),
    resetAt,
    retryAfterSeconds: 0,
    backend: 'memory',
  };
}

async function checkUpstashSlidingWindow(
  options: RateLimitOptions,
  url: string,
  token: string
): Promise<RateLimitResult | null> {
  const now = options.nowMs ?? Date.now();
  const windowStart = now - options.windowMs;
  const redisKey = `marsa:rl:${options.key}`;
  const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;

  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['ZREMRANGEBYSCORE', redisKey, 0, windowStart],
        ['ZCARD', redisKey],
        ['ZADD', redisKey, now, member],
        ['PEXPIRE', redisKey, options.windowMs],
      ]),
      cache: 'no-store',
    });

    if (!res.ok) return null;

    const results = (await res.json()) as Array<{ result?: number }>;
    const countBeforeInsert = Number(results?.[1]?.result ?? 0);

    if (countBeforeInsert >= options.limit) {
      // Undo the speculative member insert so blocked calls don't extend the block
      await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['ZREM', redisKey, member]]),
        cache: 'no-store',
      }).catch(() => {});

      const resetAt = now + options.windowMs;
      return {
        allowed: false,
        limit: options.limit,
        remaining: 0,
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil(options.windowMs / 1000)),
        backend: 'upstash',
      };
    }

    const used = countBeforeInsert + 1;
    return {
      allowed: true,
      limit: options.limit,
      remaining: Math.max(0, options.limit - used),
      resetAt: now + options.windowMs,
      retryAfterSeconds: 0,
      backend: 'upstash',
    };
  } catch {
    return null;
  }
}

export async function checkRateLimit(
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    const redisResult = await checkUpstashSlidingWindow(options, upstashUrl, upstashToken);
    if (redisResult) return redisResult;
  }

  return checkMemorySlidingWindow(options);
}
