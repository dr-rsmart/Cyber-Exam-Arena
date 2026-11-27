import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  CAMPAIGN_ORDER,
  CAMPAIGNS,
  getCampaignTotalMarks,
  isLeaderboardEligibleCampaign,
} from '../src/game/mathEngine.ts';
import {
  clearSessionCookie,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isSecureRequest,
  parseSessionCookie,
  RESET_TOKEN_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  setSessionCookie,
  TEMP_RESET_PASSWORD,
  verifyPassword,
} from './auth.ts';
import { CyberExamsDatabase, LATEST_SCHEMA_VERSION } from './db.ts';
import { MetricsRegistry } from './metrics.ts';
import { OPENAPI_SPEC } from './openapi.ts';
import { RealtimeEventHub } from './realtime.ts';
import { createDistributedCoordinator } from './redisCoordinator.ts';
import { CyberExamsRepository, type StoredAuthProfile } from './repository.ts';
import {
  applyCorsHeaders,
  applySecurityHeaders,
  getClientIp,
  SlidingWindowRateLimiter,
  verifySameOriginMutation,
} from './security.ts';
import { createStaticHandler } from './staticServer.ts';
import {
  validateCampaignId,
  validateChangePasswordPayload,
  validateForgotPasswordPayload,
  validateLeaderboardQuery,
  validateLoginPayload,
  validateMasteryPayload,
  validateProfileId,
  validateProfilePayload,
  validateProgressPayload,
  validateRegisterPayload,
  validateRunSubmission,
  ValidationError,
} from './validation.ts';

export interface ServerOptions {
  databaseUrl?: string;
  migrateDatabaseUrl?: string;
  dbPath?: string;
  staticDir?: string | null;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  authRateLimitMax?: number;
  authEmailLimitMax?: number;
  authRateLimitWindowMs?: number;
  maxSseClients?: number;
  redisUrl?: string;
  perfTestSecret?: string;
  trustProxy?: boolean;
  allowDevPasswordReset?: boolean;
  allowedOrigins?: string[];
  silentLogs?: boolean;
}

export interface CyberExamsServerHandle {
  server: http.Server;
  db: CyberExamsDatabase;
  repository: CyberExamsRepository;
  events: RealtimeEventHub;
  close: () => Promise<void>;
}

const MAX_JSON_BODY_BYTES = 64 * 1024; // 64 KB cap

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  const payload = JSON.stringify(body);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.end(payload);
}

function sendError(
  res: http.ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  requestId: string,
  details?: Record<string, string>,
): void {
  sendJson(res, statusCode, {
    error: {
      code,
      message,
      requestId,
      ...(details ? { details } : {}),
    },
  });
}

async function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new ValidationError('Content-Type must be application/json', {
      statusCode: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
    });
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new ValidationError(`Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit`, {
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
      });
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    throw new ValidationError('Request body cannot be empty', {
      statusCode: 400,
      code: 'EMPTY_BODY',
    });
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('Malformed JSON payload', {
      statusCode: 400,
      code: 'INVALID_JSON',
    });
  }
}

export async function createApp(options: ServerOptions = {}): Promise<CyberExamsServerHandle> {
  const db = await CyberExamsDatabase.connect({
    databaseUrl: options.databaseUrl,
    migrateDatabaseUrl: options.migrateDatabaseUrl,
    dbPath: options.dbPath ?? ':memory:',
  });
  const repository = new CyberExamsRepository(db);
  await repository.pruneExpiredSessions().catch(() => {});

  const startedAtMs = Date.now();
  const trustProxy =
    options.trustProxy ??
    (process.env.TRUST_PROXY === 'true' || Boolean(process.env.RAILWAY_ENVIRONMENT));
  const allowDevPasswordReset =
    options.allowDevPasswordReset ??
    (process.env.ALLOW_DEV_PASSWORD_RESET !== undefined
      ? process.env.ALLOW_DEV_PASSWORD_RESET === 'true'
      : process.env.NODE_ENV !== 'production');

  const rateLimiter = new SlidingWindowRateLimiter(
    options.rateLimitMax ?? 180,
    options.rateLimitWindowMs ?? 60_000,
  );
  const authRateLimiter = new SlidingWindowRateLimiter(
    options.authRateLimitMax ?? 20,
    options.authRateLimitWindowMs ?? 15 * 60_000,
  );
  const authEmailLimiter = new SlidingWindowRateLimiter(
    options.authEmailLimitMax ?? 10,
    options.authRateLimitWindowMs ?? 15 * 60_000,
  );
  const events = new RealtimeEventHub(options.maxSseClients);
  const coordinator = await createDistributedCoordinator(
    options.redisUrl ?? process.env.REDIS_URL,
  );
  await events.attachCoordinator(coordinator);
  const metrics = new MetricsRegistry();
  // Non-production perf-test rate-limit bypass secret — strictly ignored when NODE_ENV=production.
  const perfTestSecret =
    process.env.NODE_ENV === 'production'
      ? ''
      : (options.perfTestSecret ?? process.env.PERF_TEST_SECRET ?? '').trim();
  const isPerfBypassRequest = (req: http.IncomingMessage): boolean => {
    if (!perfTestSecret || process.env.NODE_ENV === 'production') return false;
    const supplied = req.headers['x-perf-bypass'];
    if (typeof supplied !== 'string' || supplied.length !== perfTestSecret.length) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(perfTestSecret));
    } catch {
      return false;
    }
  };
  const pruneInterval = setInterval(() => {
    void repository.pruneExpiredSessions().catch(() => {});
  }, 15 * 60_000);
  pruneInterval.unref();
  const allowedOrigins = new Set(
    options.allowedOrigins ?? [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:4000',
      'http://127.0.0.1:4000',
    ],
  );
  const staticDir =
    options.staticDir !== undefined
      ? options.staticDir
      : fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'))
        ? path.resolve(process.cwd(), 'dist')
        : null;

  const logEvent = (entry: Record<string, unknown>) => {
    if (options.silentLogs) return;
    process.stdout.write(`${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
  };

  const handleApiRequest = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: URL,
    requestId: string,
  ): Promise<void> => {
    const method = (req.method ?? 'GET').toUpperCase();
    const pathname = url.pathname;

    // Health & Readiness probes bypass rate limits for orchestrators
    if (method === 'GET' && pathname === '/api/v1/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'cyber-exam-arena-api',
        version: '1.0.0',
        uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/v1/ready') {
      const dbOk = await db.isHealthy();
      const schemaVersion = dbOk ? await db.getSchemaVersion() : 0;
      const ready = dbOk && schemaVersion === LATEST_SCHEMA_VERSION;
      sendJson(res, ready ? 200 : 503, {
        ready,
        database: dbOk ? 'ok' : 'unavailable',
        engine: db.engine,
        schemaVersion,
        expectedSchemaVersion: LATEST_SCHEMA_VERSION,
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/v1/metrics') {
      const body = metrics.renderPrometheus({
        sseClients: events.clientCount,
        maxSseClients: events.maxClients,
        pool: db.getPoolStats(),
      });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', Buffer.byteLength(body));
      res.end(body);
      return;
    }

    if (method === 'GET' && pathname === '/api/v1/openapi.json') {
      sendJson(res, 200, OPENAPI_SPEC, { 'Cache-Control': 'public, max-age=300' });
      return;
    }

    // Real-time Server-Sent Events stream (live leaderboards & role/profile sync)
    if (method === 'GET' && pathname === '/api/v1/events') {
      const once = url.searchParams.get('once') === '1';
      if (!events.attach(req, res, once)) {
        sendError(
          res,
          503,
          'EVENT_STREAM_FULL',
          'Real-time event stream capacity reached. Please retry shortly.',
          requestId,
        );
      }
      return;
    }

    // Defense-in-depth CSRF check for all cookie-authenticated mutations
    if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
      if (!verifySameOriginMutation(req, allowedOrigins)) {
        sendError(
          res,
          403,
          'CSRF_REJECTED',
          'Cross-site state-changing request rejected.',
          requestId,
        );
        return;
      }
    }

    // Enforce sliding-window rate limit on all API data endpoints (unless non-prod perf bypass matches)
    const clientIp = getClientIp(req, trustProxy);
    const secureCookie = isSecureRequest(req, trustProxy);
    const perfBypass = isPerfBypassRequest(req);

    if (!perfBypass) {
      const rl = rateLimiter.check(clientIp);
      res.setHeader('X-RateLimit-Limit', String(rl.limit));
      res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(rl.resetAtMs / 1000)));
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        sendError(
          res,
          429,
          'RATE_LIMIT_EXCEEDED',
          'Too many requests. Please slow down and retry shortly.',
          requestId,
        );
        return;
      }
    }

    const enforceAuthRateLimit = (): boolean => {
      if (perfBypass) return true;
      const arl = authRateLimiter.check(`auth:${clientIp}`);
      res.setHeader('X-RateLimit-Limit', String(arl.limit));
      res.setHeader('X-RateLimit-Remaining', String(arl.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(arl.resetAtMs / 1000)));
      if (!arl.allowed) {
        res.setHeader('Retry-After', String(arl.retryAfterSec));
        sendError(
          res,
          429,
          'AUTH_RATE_LIMIT_EXCEEDED',
          'Too many authentication attempts. Please wait before trying again.',
          requestId,
        );
        return false;
      }
      return true;
    };

    const requireSession = async (): Promise<StoredAuthProfile | null> => {
      const rawToken = parseSessionCookie(req);
      if (!rawToken) {
        sendError(
          res,
          401,
          'UNAUTHENTICATED',
          'Authentication required. Please sign in to continue.',
          requestId,
        );
        return null;
      }
      const session = await repository.getSessionProfile(hashSessionToken(rawToken));
      if (!session) {
        clearSessionCookie(res, secureCookie);
        sendError(
          res,
          401,
          'SESSION_EXPIRED',
          'Your session has expired. Please sign in again.',
          requestId,
        );
        return null;
      }
      return session;
    };

    const requireAdmin = async (): Promise<StoredAuthProfile | null> => {
      const session = await requireSession();
      if (!session) return null;
      if (session.profile.role !== 'admin') {
        sendError(
          res,
          403,
          'FORBIDDEN',
          'Administrator privileges are required for this action.',
          requestId,
        );
        return null;
      }
      return session;
    };

    // --- Authentication Endpoints (/api/v1/auth/*) ---

    // GET /api/v1/auth/me (restore active persistent session cookie)
    if (method === 'GET' && pathname === '/api/v1/auth/me') {
      const rawToken = parseSessionCookie(req);
      if (!rawToken) {
        sendJson(res, 200, { authenticated: false, profile: null, mustChangePassword: false });
        return;
      }
      const session = await repository.getSessionProfile(hashSessionToken(rawToken));
      if (!session) {
        clearSessionCookie(res, secureCookie);
        sendJson(res, 200, { authenticated: false, profile: null, mustChangePassword: false });
        return;
      }
      sendJson(res, 200, {
        authenticated: true,
        profile: session.profile,
        mustChangePassword: session.mustChangePassword,
      });
      return;
    }

    // POST /api/v1/auth/register (Sign Up with email + password + scholar profile)
    if (method === 'POST' && pathname === '/api/v1/auth/register') {
      if (!enforceAuthRateLimit()) return;
      const body = await readJsonBody(req);
      const { profile, email, password } = validateRegisterPayload(body);
      const existing = await repository.getProfileAuthByEmail(email);
      if (existing) {
        sendError(
          res,
          409,
          'EMAIL_ALREADY_REGISTERED',
          'An account with this email address already exists. Please sign in instead.',
          requestId,
        );
        return;
      }
      const passwordHash = await hashPassword(password);
      const saved = await repository.registerAccount(profile, email, passwordHash);
      const { token, tokenHash } = generateSessionToken();
      await repository.createSession(saved.id, tokenHash, SESSION_TTL_SECONDS);
      setSessionCookie(res, token, secureCookie);
      sendJson(res, 201, { profile: saved, mustChangePassword: false });
      return;
    }

    // POST /api/v1/auth/login (Sign In with email + password)
    if (method === 'POST' && pathname === '/api/v1/auth/login') {
      if (!enforceAuthRateLimit()) return;
      const body = await readJsonBody(req);
      const { email, password } = validateLoginPayload(body);

      if (!perfBypass) {
        const emailLimit = authEmailLimiter.check(`email:${email}`);
        if (!emailLimit.allowed) {
          res.setHeader('Retry-After', String(emailLimit.retryAfterSec));
          sendError(
            res,
            429,
            'AUTH_RATE_LIMIT_EXCEEDED',
            'Too many login attempts for this account. Please wait before trying again.',
            requestId,
          );
          return;
        }
      }

      const account = await repository.getProfileAuthByEmail(email);
      if (!account || !(await verifyPassword(password, account.passwordHash))) {
        void repository
          .recordAuditLog({
            targetProfileId: account?.profile.id ?? null,
            action: 'auth_login_failed',
            details: { email },
            ipAddress: clientIp,
          })
          .catch(() => {});
        sendError(
          res,
          401,
          'INVALID_CREDENTIALS',
          'Incorrect email address or password.',
          requestId,
        );
        return;
      }
      await repository.pruneExpiredSessions().catch(() => {});
      const { token, tokenHash } = generateSessionToken();
      await repository.createSession(account.profile.id, tokenHash, SESSION_TTL_SECONDS);
      setSessionCookie(res, token, secureCookie);
      sendJson(res, 200, {
        profile: account.profile,
        mustChangePassword: account.mustChangePassword,
      });
      return;
    }

    // POST /api/v1/auth/logout (Sign Out & clear persistent session)
    if (method === 'POST' && pathname === '/api/v1/auth/logout') {
      const rawToken = parseSessionCookie(req);
      if (rawToken) {
        await repository.deleteSession(hashSessionToken(rawToken));
      }
      clearSessionCookie(res, secureCookie);
      sendJson(res, 200, { ok: true });
      return;
    }

    // POST /api/v1/auth/forgot-password
    // Production mode: issues a single-use cryptographic reset token without overwriting password or enumerating accounts.
    // Local dev mode (ALLOW_DEV_PASSWORD_RESET=true): resets password to Password123 and forces immediate change.
    if (method === 'POST' && pathname === '/api/v1/auth/forgot-password') {
      if (!enforceAuthRateLimit()) return;
      const body = await readJsonBody(req);
      const { email } = validateForgotPasswordPayload(body);
      const account = await repository.getProfileAuthByEmail(email);

      if (!allowDevPasswordReset) {
        if (account) {
          const { tokenHash } = generateSessionToken();
          await repository.createPasswordResetToken(
            account.profile.id,
            tokenHash,
            RESET_TOKEN_TTL_SECONDS,
          );
          logEvent({
            level: 'info',
            event: 'password_reset_token_issued',
            requestId,
            profileId: account.profile.id,
          });
        }
        sendJson(res, 200, {
          ok: true,
          email,
          mustChangePassword: false,
          message:
            'If an account matches that email address, password reset instructions have been sent.',
        });
        return;
      }

      if (!account) {
        sendError(
          res,
          404,
          'ACCOUNT_NOT_FOUND',
          'No scholar account was found with that email address.',
          requestId,
        );
        return;
      }
      const tempHash = await hashPassword(TEMP_RESET_PASSWORD);
      await repository.updatePassword(account.profile.id, tempHash, true);
      await repository.deleteProfileSessions(account.profile.id);
      clearSessionCookie(res, secureCookie);
      sendJson(res, 200, {
        ok: true,
        email,
        temporaryPassword: TEMP_RESET_PASSWORD,
        mustChangePassword: true,
        message: `Your password has been reset to ${TEMP_RESET_PASSWORD}. Please choose a new password now.`,
      });
      return;
    }

    // POST /api/v1/auth/change-password (supports signed resetToken OR current/temp password)
    if (method === 'POST' && pathname === '/api/v1/auth/change-password') {
      if (!enforceAuthRateLimit()) return;
      const body = await readJsonBody(req);
      const { email, currentPassword, resetToken, newPassword } =
        validateChangePasswordPayload(body);

      let account: StoredAuthProfile | null;

      if (resetToken) {
        account = await repository.consumePasswordResetToken(hashSessionToken(resetToken));
        if (!account) {
          sendError(
            res,
            401,
            'INVALID_RESET_TOKEN',
            'Password reset token is invalid or has expired.',
            requestId,
          );
          return;
        }
      } else {
        account = email ? await repository.getProfileAuthByEmail(email) : null;
        if (!account) {
          const rawToken = parseSessionCookie(req);
          if (rawToken) {
            account = await repository.getSessionProfile(hashSessionToken(rawToken));
          }
        }
        if (
          !account ||
          !currentPassword ||
          !(await verifyPassword(currentPassword, account.passwordHash))
        ) {
          sendError(
            res,
            401,
            'INVALID_CREDENTIALS',
            'Current or temporary password is incorrect.',
            requestId,
          );
          return;
        }
      }

      const nextHash = await hashPassword(newPassword);
      const updated = await repository.updatePassword(account.profile.id, nextHash, false);
      await repository.deleteProfileSessions(account.profile.id);
      const { token, tokenHash } = generateSessionToken();
      await repository.createSession(account.profile.id, tokenHash, SESSION_TTL_SECONDS);
      setSessionCookie(res, token, secureCookie);
      void repository
        .recordAuditLog({
          actorProfileId: account.profile.id,
          targetProfileId: account.profile.id,
          action: 'auth_password_changed',
          details: { viaResetToken: Boolean(resetToken) },
          ipAddress: clientIp,
        })
        .catch(() => {});

      sendJson(res, 200, {
        profile: updated ?? account.profile,
        mustChangePassword: false,
      });
      return;
    }

    // --- Admin RBAC & Audit Log Endpoints (/api/v1/admin/*) ---

    if (method === 'GET' && pathname === '/api/v1/admin/audit-logs') {
      const admin = await requireAdmin();
      if (!admin) return;
      const rawLimit = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
      const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, rawLimit)) : 50;
      const logs = await repository.listAuditLogs(limit);
      sendJson(res, 200, { logs });
      return;
    }

    const adminRoleMatch = /^\/api\/v1\/admin\/profiles\/([^/]+)\/role$/.exec(pathname);
    if (adminRoleMatch && method === 'PUT') {
      const admin = await requireAdmin();
      if (!admin) return;
      const targetId = validateProfileId(decodeURIComponent(adminRoleMatch[1]));
      const body = await readJsonBody(req);
      const rawRole =
        body && typeof body === 'object' && !Array.isArray(body)
          ? (body as Record<string, unknown>).role
          : null;
      if (rawRole !== 'scholar' && rawRole !== 'admin') {
        sendError(res, 400, 'VALIDATION_ERROR', 'Role must be "scholar" or "admin".', requestId);
        return;
      }
      const updated = await repository.updateProfileRole(targetId, rawRole);
      if (!updated) {
        sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
        return;
      }
      await repository.recordAuditLog({
        actorProfileId: admin.profile.id,
        targetProfileId: targetId,
        action: 'admin_role_changed',
        details: { role: rawRole },
        ipAddress: clientIp,
      });
      events.broadcast('role_changed', { profileId: targetId, role: rawRole });
      sendJson(res, 200, { profile: updated });
      return;
    }

    // GET /api/v1/campaigns
    if (method === 'GET' && pathname === '/api/v1/campaigns') {
      const campaigns = CAMPAIGN_ORDER.map((id) => ({
        ...CAMPAIGNS[id],
        totalMarks: getCampaignTotalMarks(id),
      }));
      sendJson(res, 200, { campaigns }, { 'Cache-Control': 'public, max-age=300' });
      return;
    }

    // GET /api/v1/leaderboards
    if (method === 'GET' && pathname === '/api/v1/leaderboards') {
      const query = validateLeaderboardQuery(url);
      const data = await repository.getLeaderboard(
        query.board,
        query.campaign,
        query.limit,
        query.offset,
      );
      sendJson(res, 200, data, { 'Cache-Control': 'no-cache' });
      return;
    }

    // GET /api/v1/profiles (public scholar directory — PII stripped)
    if (method === 'GET' && pathname === '/api/v1/profiles') {
      const rawLimit = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
      const rawOffset = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
      const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 50;
      const offset = Number.isFinite(rawOffset) ? Math.max(0, rawOffset) : 0;
      const result = await repository.listProfiles(limit, offset);
      sendJson(res, 200, { ...result, limit, offset });
      return;
    }

    // POST /api/v1/profiles (authenticated scholar profile update)
    if (method === 'POST' && pathname === '/api/v1/profiles') {
      const session = await requireSession();
      if (!session) return;
      const body = await readJsonBody(req);
      const profile = validateProfilePayload(body, session.profile.id);
      const saved = await repository.upsertProfile(profile);
      sendJson(res, 200, { profile: saved });
      return;
    }

    // POST /api/v1/runs (authenticated + ownership-enforced + idempotent)
    if (method === 'POST' && pathname === '/api/v1/runs') {
      const session = await requireSession();
      if (!session) return;
      const body = await readJsonBody(req);
      const bodyObj =
        body && typeof body === 'object' && !Array.isArray(body)
          ? (body as Record<string, unknown>)
          : null;
      if (
        bodyObj &&
        typeof bodyObj.profileId === 'string' &&
        bodyObj.profileId.trim().length > 0 &&
        bodyObj.profileId.trim() !== session.profile.id
      ) {
        sendError(
          res,
          403,
          'FORBIDDEN',
          'You can only submit runs for your own signed-in scholar account.',
          requestId,
        );
        return;
      }
      const idempotencyHeader =
        typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key'].trim()
          : undefined;
      const payload = validateRunSubmission(body, {
        expectedProfileId: session.profile.id,
        idempotencyKey: idempotencyHeader,
      });
      if (!isLeaderboardEligibleCampaign(payload.campaignId)) {
        sendJson(res, 200, {
          recorded: false,
          practiceOnly: true,
          campaignId: payload.campaignId,
          message:
            'Classic Arena test runs are for practice only and do not count toward the leaderboard.',
        });
        return;
      }
      const rankings = await repository.recordRun(payload);
      if (!rankings) {
        sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
        return;
      }
      events.broadcast('leaderboard_updated', {
        campaignId: payload.campaignId,
        profileId: session.profile.id,
        runId: rankings.entry.id,
      });
      sendJson(res, 201, rankings);
      return;
    }

    // Parameterized profile routes (authenticated + strict ownership check):
    // GET /api/v1/profiles/:id
    // PUT /api/v1/profiles/:id
    // GET /api/v1/profiles/:id/progress
    // PUT /api/v1/profiles/:id/progress/:campaignId
    // PUT /api/v1/profiles/:id/mastery/:campaignId
    const profileMatch = /^\/api\/v1\/profiles\/([^/]+)(?:\/(progress|mastery)(?:\/([^/]+))?)?$/.exec(
      pathname,
    );
    if (profileMatch) {
      const profileId = validateProfileId(decodeURIComponent(profileMatch[1]));
      const subresource = profileMatch[2];
      const subCampaign = profileMatch[3];

      const session = await requireSession();
      if (!session) return;
      if (session.profile.id !== profileId) {
        sendError(
          res,
          403,
          'FORBIDDEN',
          'You can only access or modify your own scholar profile.',
          requestId,
        );
        return;
      }

      if (!subresource && method === 'PUT') {
        const body = await readJsonBody(req);
        const profile = validateProfilePayload(body, profileId);
        const saved = await repository.upsertProfile(profile);
        events.broadcast('profile_updated', { profileId });
        sendJson(res, 200, { profile: saved });
        return;
      }

      if (!subresource && method === 'GET') {
        const state = await repository.getProfileState(profileId);
        if (!state) {
          sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
          return;
        }
        sendJson(res, 200, state);
        return;
      }

      if (subresource === 'progress' && !subCampaign && method === 'GET') {
        const state = await repository.getProfileState(profileId);
        if (!state) {
          sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
          return;
        }
        sendJson(res, 200, state);
        return;
      }

      if (subresource === 'progress' && subCampaign && method === 'PUT') {
        const campaignId = validateCampaignId(decodeURIComponent(subCampaign));
        const body = await readJsonBody(req);
        const { bestScore, highestUnlockedSector } = validateProgressPayload(body, campaignId);
        const updated = await repository.upsertProgress(
          profileId,
          campaignId,
          bestScore,
          highestUnlockedSector,
        );
        if (!updated) {
          sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
          return;
        }
        sendJson(res, 200, { progress: updated });
        return;
      }

      if (subresource === 'mastery' && subCampaign && method === 'PUT') {
        const campaignId = validateCampaignId(decodeURIComponent(subCampaign));
        const body = await readJsonBody(req);
        const mastery = validateMasteryPayload(body, campaignId);
        const updated = await repository.upsertMastery(profileId, campaignId, mastery);
        if (!updated) {
          sendError(res, 404, 'PROFILE_NOT_FOUND', 'Profile not found', requestId);
          return;
        }
        sendJson(res, 200, { campaignId, mastery: updated });
        return;
      }
    }

    sendError(res, 404, 'NOT_FOUND', `Route ${method} ${pathname} not found`, requestId);
  };

  const serveStatic = createStaticHandler(staticDir);

  const server = http.createServer((req, res) => {
    const startMs = Date.now();
    const requestId =
      typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id'].length <= 64
        ? req.headers['x-request-id']
        : crypto.randomUUID();

    applySecurityHeaders(res, requestId, isSecureRequest(req, trustProxy));
    applyCorsHeaders(req, res, allowedOrigins);

    if ((req.method ?? '').toUpperCase() === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    } catch {
      sendError(res, 400, 'BAD_REQUEST', 'Invalid request URL', requestId);
      return;
    }

    res.on('finish', () => {
      const durationMs = Date.now() - startMs;
      metrics.observeRequest(req.method ?? 'GET', url.pathname, res.statusCode, durationMs);
      logEvent({
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        requestId,
        method: req.method,
        path: url.pathname,
        status: res.statusCode,
        durationMs,
      });
    });

    if (url.pathname.startsWith('/api/')) {
      void handleApiRequest(req, res, url, requestId).catch((err: unknown) => {
        if (err instanceof ValidationError) {
          sendError(res, err.statusCode, err.code, err.message, requestId, err.details);
          return;
        }
        logEvent({
          level: 'error',
          requestId,
          message: err instanceof Error ? err.message : String(err),
        });
        sendError(res, 500, 'INTERNAL_ERROR', 'Internal server error', requestId);
      });
      return;
    }

    if (!serveStatic(req, res, url)) {
      sendError(res, 404, 'NOT_FOUND', 'Resource not found', requestId);
    }
  });

  const close = async (): Promise<void> => {
    clearInterval(pruneInterval);
    metrics.dispose();
    events.closeAll();
    await coordinator.close();
    await new Promise<void>((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    await db.close();
  };

  return { server, db, repository, events, close };
}
