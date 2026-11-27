import type http from 'node:http';
import path from 'node:path';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private lastCleanupMs = Date.now();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  public check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    let timestamps = this.buckets.get(key) ?? [];
    timestamps = timestamps.filter((t) => t > cutoff);

    if (nowMs - this.lastCleanupMs > this.windowMs) {
      this.cleanup(cutoff);
      this.lastCleanupMs = nowMs;
    }

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? nowMs;
      const resetAtMs = oldest + this.windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
      this.buckets.set(key, timestamps);
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAtMs,
        retryAfterSec,
      };
    }

    timestamps.push(nowMs);
    this.buckets.set(key, timestamps);
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      resetAtMs: (timestamps[0] ?? nowMs) + this.windowMs,
      retryAfterSec: 0,
    };
  }

  private cleanup(cutoff: number): void {
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

export function applySecurityHeaders(
  res: http.ServerResponse,
  requestId: string,
  enableHsts = false,
): void {
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (enableHsts) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
}

export function applyCorsHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  allowedOrigins: Set<string>,
): void {
  const origin = req.headers.origin;
  if (!origin) return;
  if (allowedOrigins.has(origin) || allowedOrigins.has('*')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Request-Id, Idempotency-Key');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

export function getClientIp(req: http.IncomingMessage, trustProxy = false): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress ?? 'unknown';
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated mutations.
 * Blocks requests with Sec-Fetch-Site: cross-site or an untrusted Origin header.
 */
export function verifySameOriginMutation(
  req: http.IncomingMessage,
  allowedOrigins: Set<string>,
): boolean {
  const secFetchSite = req.headers['sec-fetch-site'];
  if (typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') {
    return false;
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim().length > 0) {
    if (allowedOrigins.has(origin) || allowedOrigins.has('*')) {
      return true;
    }
    const host = req.headers.host;
    if (host) {
      try {
        const parsed = new URL(origin);
        if (parsed.host === host) return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  return true;
}

/**
 * Resolves a request pathname safely within `rootDir`, returning null if any
 * traversal or null-byte attempt escapes `rootDir`.
 */
export function resolveSafeStaticPath(rootDir: string, pathname: string): string | null {
  if (pathname.includes('\0')) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  const resolvedRoot = path.resolve(rootDir);
  const relative = decoded.replace(/^\/+/, '');
  const candidate = path.resolve(resolvedRoot, relative);
  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return candidate;
}
