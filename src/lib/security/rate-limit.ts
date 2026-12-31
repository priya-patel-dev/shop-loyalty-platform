import { NextRequest, NextResponse } from 'next/server';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let lastCleanup = Date.now();

function cleanupExpired(now: number): void {
  if (now - lastCleanup < 60_000 && buckets.size < 2000) return;
  lastCleanup = now;
  for (const [k, b] of buckets.entries()) {
    if (b.resetAt <= now) buckets.delete(k);
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
}

/**
 * In-memory fixed-window rate limiter.
 * Note: For multi-region/distributed Vercel production traffic, pair with
 * Vercel Firewall WAF rules or Upstash Redis rate limiting.
 */
export function checkRateLimit(opts: RateLimitOptions): NextResponse | null {
  const now = Date.now();
  cleanupExpired(now);

  const existing = buckets.get(opts.key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(opts.key, { count: 1, resetAt: now + opts.windowMs });
    return null;
  }

  if (existing.count >= opts.limit) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(retryAfter),
        },
      }
    );
  }

  existing.count += 1;
  return null;
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
