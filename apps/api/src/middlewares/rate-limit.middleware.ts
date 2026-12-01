import { Request, Response, NextFunction } from 'express';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
  message?: string;
  skip?: (req: Request) => boolean;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const store = new Map<string, BucketEntry>();
  const {
    windowMs,
    maxRequests,
    keyPrefix = 'rl',
    message = 'Too many requests. Please slow down and try again shortly.',
    skip,
  } = options;

  // Periodic cleanup of expired buckets; unref() so Node/Vitest exits cleanly
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) {
        store.delete(k);
      }
    }
  }, Math.max(windowMs, 60_000));
  if (typeof cleanupTimer.unref === 'function') {
    cleanupTimer.unref();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    if (skip && skip(req)) {
      return next();
    }

    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket.remoteAddress ||
      'unknown';

    const key = `${keyPrefix}:${clientIp}`;
    const now = Date.now();
    let entry = store.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 1, resetAt: now + windowMs };
      store.set(key, entry);
    } else {
      entry.count += 1;
    }

    const remaining = Math.max(maxRequests - entry.count, 0);
    const resetSeconds = Math.max(Math.ceil((entry.resetAt - now) / 1000), 1);

    res.setHeader('RateLimit-Limit', String(maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      return res.status(429).json({
        success: false,
        message,
        error: {
          code: 'TOO_MANY_REQUESTS',
          details: { retryAfterSeconds: resetSeconds },
        },
      });
    }

    return next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 300,
  keyPrefix: 'api',
  skip: () => process.env.NODE_ENV === 'test',
});

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
  skip: () => process.env.NODE_ENV === 'test',
});
