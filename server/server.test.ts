import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from './app.ts';
import { resolveSafeStaticPath } from './security.ts';

async function startTestServer(options?: Parameters<typeof createApp>[0]) {
  const handle = await createApp({
    dbPath: ':memory:',
    staticDir: null,
    silentLogs: true,
    allowDevPasswordReset: true,
    ...options,
  });
  await new Promise<void>((resolve) => handle.server.listen(0, '127.0.0.1', resolve));
  const addr = handle.server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { ...handle, baseUrl };
}

async function registerScholar(
  baseUrl: string,
  payload: { displayName: string; email: string; password: string; school?: string; avatarId?: string },
) {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  assert.equal(res.status, 201);
  const cookie = res.headers.get('set-cookie')?.split(';')[0] ?? '';
  assert.ok(cookie.startsWith('cyber_exam_arena_session='));
  const body = (await res.json()) as {
    profile: { id: string; handle: string; email: string; displayName: string };
  };
  return { profile: body.profile, cookie };
}

test('health, readiness, campaigns, and HTTP security headers are enforced', async () => {
  const app = await startTestServer();
  try {
    const healthRes = await fetch(`${app.baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    assert.ok(healthRes.headers.get('x-request-id'));
    const health = (await healthRes.json()) as { status: string };
    assert.equal(health.status, 'ok');

    const readyRes = await fetch(`${app.baseUrl}/api/v1/ready`);
    assert.equal(readyRes.status, 200);
    const ready = (await readyRes.json()) as { ready: boolean; engine: string; schemaVersion: number };
    assert.equal(ready.ready, true);
    assert.equal(ready.engine, 'sqlite');
    assert.equal(ready.schemaVersion, 5);

    const openApiRes = await fetch(`${app.baseUrl}/api/v1/openapi.json`);
    assert.equal(openApiRes.status, 200);
    const openApi = (await openApiRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(openApi.openapi, '3.1.0');
    assert.ok('/runs' in openApi.paths);
    assert.ok('/events' in openApi.paths);

    const campaignsRes = await fetch(`${app.baseUrl}/api/v1/campaigns`);
    assert.equal(campaignsRes.status, 200);
    const { campaigns } = (await campaignsRes.json()) as {
      campaigns: Array<{ id: string; totalMarks: number }>;
    };
    assert.equal(campaigns.length, 3);
    assert.equal(campaigns.find((c) => c.id === 'nsc-2025-p1')?.totalMarks, 150);
    assert.equal(campaigns.find((c) => c.id === 'nsc-2025-p2')?.totalMarks, 150);
  } finally {
    await app.close();
  }
});

test('authenticated profile, monotonic mastery, idempotent runs, and SQL-native dual leaderboards', async () => {
  const app = await startTestServer();
  try {
    // 1. Register two authenticated scholars
    const { profile: ace, cookie: aceCookie } = await registerScholar(app.baseUrl, {
      displayName: 'Thandi Accuracy',
      email: 'thandi@academy.edu',
      password: 'PasswordAce1',
      school: 'Pretoria High',
      avatarId: 'gold-crest',
    });
    assert.equal(ace.handle, '@thandi_accuracy');

    const { profile: speed, cookie: speedCookie } = await registerScholar(app.baseUrl, {
      displayName: 'Sipho Turbo',
      email: 'sipho@academy.edu',
      password: 'PasswordSpeed1',
      school: 'Rondebosch',
      avatarId: 'turquoise-prism',
    });

    // Public directory MUST strip email PII
    const publicListRes = await fetch(`${app.baseUrl}/api/v1/profiles`);
    assert.equal(publicListRes.status, 200);
    const publicList = (await publicListRes.json()) as {
      profiles: Array<Record<string, unknown>>;
    };
    assert.equal(publicList.profiles.length, 2);
    for (const p of publicList.profiles) {
      assert.equal('email' in p, false, 'Public /api/v1/profiles must not leak email PII');
    }

    // 2. Persist mastery and verify monotonic upgrade protection (mastered cannot downgrade to missed)
    const m1 = await fetch(`${app.baseUrl}/api/v1/profiles/${ace.id}/mastery/nsc-2025-p1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: aceCookie },
      body: JSON.stringify({ mastery: { 'p1-q1-1-1': 'mastered' } }),
    });
    assert.equal(m1.status, 200);

    const m2 = await fetch(`${app.baseUrl}/api/v1/profiles/${ace.id}/mastery/nsc-2025-p1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: aceCookie },
      body: JSON.stringify({ mastery: { 'p1-q1-1-1': 'missed' } }),
    });
    assert.equal(m2.status, 200);
    const m2Body = (await m2.json()) as { mastery: Record<string, string> };
    assert.equal(m2Body.mastery['p1-q1-1-1'], 'mastered');

    // 3. Submit runs with Idempotency-Key and verify Exam Mark vs Fastest Fingers SQL-native ranks
    const aceRunPayload = {
      profileId: ace.id,
      campaignId: 'nsc-2025-p1',
      examMarksEarned: 150,
      speedPoints: 10500,
      avgSpeedPct: 70,
      equationsSolved: 49,
      accuracy: 100,
      elapsedSec: 1500,
      hintsUsed: 0,
    };
    const aceRun = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: aceCookie,
        'Idempotency-Key': 'run-key-ace-001',
      },
      body: JSON.stringify(aceRunPayload),
    });
    assert.equal(aceRun.status, 201);
    const aceRankings = (await aceRun.json()) as {
      entry: { id: string };
      examMarkRank: number;
      fastestFingersRank: number;
    };
    assert.equal(aceRankings.examMarkRank, 1);

    // Repeating same Idempotency-Key returns existing run without duplicate insertion
    const aceRunRetry = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: aceCookie,
        'Idempotency-Key': 'run-key-ace-001',
      },
      body: JSON.stringify(aceRunPayload),
    });
    assert.equal(aceRunRetry.status, 201);
    const aceRankingsRetry = (await aceRunRetry.json()) as { entry: { id: string } };
    assert.equal(aceRankingsRetry.entry.id, aceRankings.entry.id);

    const speedRun = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: speedCookie },
      body: JSON.stringify({
        profileId: speed.id,
        campaignId: 'nsc-2025-p1',
        examMarksEarned: 146,
        speedPoints: 14200,
        avgSpeedPct: 97,
        equationsSolved: 48,
        accuracy: 96,
        elapsedSec: 900,
        hintsUsed: 0,
      }),
    });
    assert.equal(speedRun.status, 201);
    const speedRankings = (await speedRun.json()) as {
      examMarkRank: number;
      fastestFingersRank: number;
    };
    assert.equal(speedRankings.examMarkRank, 2);
    assert.equal(speedRankings.fastestFingersRank, 1);

    // 4. Query paginated leaderboard
    const lbRes = await fetch(
      `${app.baseUrl}/api/v1/leaderboards?board=fastest_fingers&campaign=nsc-2025-p1&limit=2&offset=0`,
    );
    assert.equal(lbRes.status, 200);
    const lb = (await lbRes.json()) as {
      total: number;
      rows: Array<{ rank: number; entry: { playerId: string; speedPoints: number } }>;
    };
    assert.equal(lb.rows.length, 2);
    assert.ok(lb.total >= 6); // 4 seeded + 2 players
    assert.equal(lb.rows[0].entry.playerId, speed.id);
    assert.equal(lb.rows[0].entry.speedPoints, 14200);

    // 5. Verify authenticated profile progress automatically updated bestScore from run
    const progRes = await fetch(`${app.baseUrl}/api/v1/profiles/${speed.id}/progress`, {
      headers: { Cookie: speedCookie },
    });
    assert.equal(progRes.status, 200);
    const prog = (await progRes.json()) as {
      progress: Record<string, { bestScore: number }>;
    };
    assert.equal(prog.progress['nsc-2025-p1'].bestScore, 14200);
  } finally {
    await app.close();
  }
});

test('IDOR protection rejects unauthenticated (401) and cross-account (403) mutations', async () => {
  const app = await startTestServer();
  try {
    const { profile: alice } = await registerScholar(app.baseUrl, {
      displayName: 'Alice Owner',
      email: 'alice@academy.edu',
      password: 'AlicePassword1',
    });
    const { cookie: bobCookie } = await registerScholar(app.baseUrl, {
      displayName: 'Bob Attacker',
      email: 'bob@academy.edu',
      password: 'BobPassword1',
    });

    // Unauthenticated requests => 401
    const unauthProg = await fetch(`${app.baseUrl}/api/v1/profiles/${alice.id}/progress`);
    assert.equal(unauthProg.status, 401);

    const unauthRun = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: alice.id,
        campaignId: 'classic',
        examMarksEarned: 10,
        speedPoints: 800,
        avgSpeedPct: 80,
        equationsSolved: 3,
        accuracy: 100,
        elapsedSec: 60,
        hintsUsed: 0,
      }),
    });
    assert.equal(unauthRun.status, 401);

    // Cross-user IDOR attempts (Bob trying to read/mutate Alice) => 403
    const idorRead = await fetch(`${app.baseUrl}/api/v1/profiles/${alice.id}/progress`, {
      headers: { Cookie: bobCookie },
    });
    assert.equal(idorRead.status, 403);

    const idorProfileEdit = await fetch(`${app.baseUrl}/api/v1/profiles/${alice.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ displayName: 'Hacked Alice' }),
    });
    assert.equal(idorProfileEdit.status, 403);

    const idorMastery = await fetch(`${app.baseUrl}/api/v1/profiles/${alice.id}/mastery/classic`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({ mastery: { 'c-s1-1': 'mastered' } }),
    });
    assert.equal(idorMastery.status, 403);

    const idorRun = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: bobCookie },
      body: JSON.stringify({
        profileId: alice.id,
        campaignId: 'classic',
        examMarksEarned: 10,
        speedPoints: 800,
        avgSpeedPct: 80,
        equationsSolved: 3,
        accuracy: 100,
        elapsedSec: 60,
        hintsUsed: 0,
      }),
    });
    assert.equal(idorRun.status, 403);
  } finally {
    await app.close();
  }
});

test('anti-tamper score validation, payload size/type guards, and proxy-safe rate limiting reject abuse', async () => {
  const app = await startTestServer({
    rateLimitMax: 6,
    rateLimitWindowMs: 60_000,
    authRateLimitMax: 10,
    trustProxy: false,
  });
  try {
    const { profile, cookie } = await registerScholar(app.baseUrl, {
      displayName: 'Audit Tester',
      email: 'audit@academy.edu',
      password: 'AuditPassword1',
    });

    // Impossible speedPoints > examMarksEarned * 100 => 422 SCORE_INTEGRITY_VIOLATION
    const tamperRes = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        profileId: profile.id,
        campaignId: 'nsc-2025-p1',
        examMarksEarned: 10,
        speedPoints: 9999,
        avgSpeedPct: 99,
        equationsSolved: 5,
        accuracy: 100,
        elapsedSec: 60,
        hintsUsed: 0,
      }),
    });
    assert.equal(tamperRes.status, 422);
    const tamperBody = (await tamperRes.json()) as { error: { code: string } };
    assert.equal(tamperBody.error.code, 'SCORE_INTEGRITY_VIOLATION');

    // Wrong Content-Type => 415
    const wrongType = await fetch(`${app.baseUrl}/api/v1/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Cookie: cookie },
      body: 'not json',
    });
    assert.equal(wrongType.status, 415);

    // Oversized body > 64KB => 413
    const hugeRes = await fetch(`${app.baseUrl}/api/v1/profiles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ displayName: 'A'.repeat(70_000) }),
    });
    assert.equal(hugeRes.status, 413);

    // Unknown puzzleId in mastery => 422
    const badMastery = await fetch(`${app.baseUrl}/api/v1/profiles/${profile.id}/mastery/classic`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ mastery: { 'injected-fake-id': 'mastered' } }),
    });
    assert.equal(badMastery.status, 422);

    // Exhaust remaining rate limit quota — spoofed X-Forwarded-For must NOT bypass limiter
    const okSixth = await fetch(`${app.baseUrl}/api/v1/campaigns`, {
      headers: { 'X-Forwarded-For': '203.0.113.10' },
    });
    assert.equal(okSixth.status, 200);
    const limited = await fetch(`${app.baseUrl}/api/v1/campaigns`, {
      headers: { 'X-Forwarded-For': '203.0.113.99' },
    });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  } finally {
    await app.close();
  }
});

test('production forgot-password mode prevents account takeover and email enumeration, and auth rate limiter blocks brute force', async () => {
  const app = await startTestServer({
    allowDevPasswordReset: false,
    authRateLimitMax: 4,
    authRateLimitWindowMs: 60_000,
  });
  try {
    await registerScholar(app.baseUrl, {
      displayName: 'Prod Scholar',
      email: 'prod@academy.edu',
      password: 'RealOwnerPassword1',
    });

    // Both existing and nonexistent emails return generic 200 without temporaryPassword
    const forgotExisting = await fetch(`${app.baseUrl}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'prod@academy.edu' }),
    });
    assert.equal(forgotExisting.status, 200);
    const existingBody = (await forgotExisting.json()) as Record<string, unknown>;
    assert.equal('temporaryPassword' in existingBody, false);
    assert.equal(existingBody.mustChangePassword, false);

    const forgotUnknown = await fetch(`${app.baseUrl}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@academy.edu' }),
    });
    assert.equal(forgotUnknown.status, 200);

    // Password123 MUST NOT work against the owner's account in production mode
    const takeoverAttempt = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'prod@academy.edu', password: 'Password123' }),
    });
    assert.equal(takeoverAttempt.status, 401);

    // 5th auth call triggers strict auth rate limiter (429 AUTH_RATE_LIMIT_EXCEEDED)
    const bruteBlocked = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'prod@academy.edu', password: 'WrongPassword!' }),
    });
    assert.equal(bruteBlocked.status, 429);
    const bruteBody = (await bruteBlocked.json()) as { error: { code: string } };
    assert.equal(bruteBody.error.code, 'AUTH_RATE_LIMIT_EXCEEDED');
  } finally {
    await app.close();
  }
});

test('resolveSafeStaticPath blocks directory traversal and null-byte attacks', () => {
  const root = 'C:\\tmp\\cyber-dist';
  assert.ok(resolveSafeStaticPath(root, '/index.html')?.endsWith('index.html'));
  assert.equal(resolveSafeStaticPath(root, '/../secret.env'), null);
  assert.equal(resolveSafeStaticPath(root, '/%2e%2e/secret.env'), null);
  assert.equal(resolveSafeStaticPath(root, '/index.html\0.png'), null);
});

test('email/password sign-up, persistent session cookie, sign-out, login, and Password123 reset flow', async () => {
  const app = await startTestServer();
  try {
    // 1. Register new account with email & password
    const regRes = await fetch(`${app.baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Ricardo Smart',
        email: 'ricardo@academy.edu',
        password: 'InitialSecret99',
        school: 'Pretoria High',
        avatarId: 'gold-crest',
      }),
    });
    assert.equal(regRes.status, 201);
    const regCookie = regRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    assert.ok(regCookie.startsWith('cyber_exam_arena_session='), 'Expected HttpOnly session cookie');
    const regBody = (await regRes.json()) as {
      profile: { id: string; email: string; displayName: string };
    };
    assert.equal(regBody.profile.email, 'ricardo@academy.edu');

    // Duplicate email rejected with 409
    const dupRes = await fetch(`${app.baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Duplicate User',
        email: 'RICARDO@ACADEMY.EDU',
        password: 'AnotherPassword1',
      }),
    });
    assert.equal(dupRes.status, 409);

    // 2. Persistent session remains logged in via /api/v1/auth/me
    const meRes = await fetch(`${app.baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: regCookie },
    });
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as {
      authenticated: boolean;
      profile: { id: string; email: string } | null;
      mustChangePassword: boolean;
    };
    assert.equal(meBody.authenticated, true);
    assert.equal(meBody.profile?.email, 'ricardo@academy.edu');
    assert.equal(meBody.mustChangePassword, false);

    // 3. Sign out clears session
    const logoutRes = await fetch(`${app.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Cookie: regCookie },
    });
    assert.equal(logoutRes.status, 200);
    const meAfterLogout = (await (
      await fetch(`${app.baseUrl}/api/v1/auth/me`, { headers: { Cookie: regCookie } })
    ).json()) as { authenticated: boolean };
    assert.equal(meAfterLogout.authenticated, false);

    // 4. Sign in with wrong password fails (401); right password succeeds (200)
    const badLogin = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ricardo@academy.edu', password: 'WrongPassword!' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ricardo@academy.edu', password: 'InitialSecret99' }),
    });
    assert.equal(goodLogin.status, 200);

    // 5. Forgot password resets password to Password123 and sets mustChangePassword
    const forgotRes = await fetch(`${app.baseUrl}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ricardo@academy.edu' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotBody = (await forgotRes.json()) as {
      temporaryPassword: string;
      mustChangePassword: boolean;
    };
    assert.equal(forgotBody.temporaryPassword, 'Password123');
    assert.equal(forgotBody.mustChangePassword, true);

    // Signing in with Password123 succeeds and flags mustChangePassword = true
    const tempLogin = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ricardo@academy.edu', password: 'Password123' }),
    });
    assert.equal(tempLogin.status, 200);
    const tempLoginBody = (await tempLogin.json()) as { mustChangePassword: boolean };
    assert.equal(tempLoginBody.mustChangePassword, true);

    // 6. Changing password rejects Password123 as the new password (400)
    const badChange = await fetch(`${app.baseUrl}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ricardo@academy.edu',
        currentPassword: 'Password123',
        newPassword: 'Password123',
      }),
    });
    assert.equal(badChange.status, 400);

    // 7. Setting a fresh password succeeds, clears mustChangePassword, and issues fresh session
    const changeRes = await fetch(`${app.baseUrl}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ricardo@academy.edu',
        currentPassword: 'Password123',
        newPassword: 'BrandNewPassword2026!',
      }),
    });
    assert.equal(changeRes.status, 200);
    const changeBody = (await changeRes.json()) as { mustChangePassword: boolean };
    assert.equal(changeBody.mustChangePassword, false);

    // Login with new password works cleanly
    const finalLogin = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ricardo@academy.edu',
        password: 'BrandNewPassword2026!',
      }),
    });
    assert.equal(finalLogin.status, 200);
    const finalBody = (await finalLogin.json()) as { mustChangePassword: boolean };
    assert.equal(finalBody.mustChangePassword, false);
  } finally {
    await app.close();
  }
});

test('CSRF cross-site guard and per-email login lockout block distributed credential stuffing', async () => {
  const app = await startTestServer({
    trustProxy: true,
    authRateLimitMax: 50,
    authEmailLimitMax: 3,
    authRateLimitWindowMs: 60_000,
  });
  try {
    await registerScholar(app.baseUrl, {
      displayName: 'Target Scholar',
      email: 'target@academy.edu',
      password: 'StrongPassword2026',
    });

    // Cross-site Sec-Fetch-Site mutation rejected with 403 CSRF_REJECTED
    const csrfRes = await fetch(`${app.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
    });
    assert.equal(csrfRes.status, 403);
    const csrfBody = (await csrfRes.json()) as { error: { code: string } };
    assert.equal(csrfBody.error.code, 'CSRF_REJECTED');

    // Untrusted foreign Origin rejected with 403 CSRF_REJECTED
    const originRes = await fetch(`${app.baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(originRes.status, 403);

    // Per-email lockout triggers on 4th attempt even when rotating client IPs
    for (let i = 1; i <= 3; i += 1) {
      const attempt = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `198.51.100.${i}`,
        },
        body: JSON.stringify({ email: 'target@academy.edu', password: 'WrongPassword!' }),
      });
      assert.equal(attempt.status, 401);
    }

    const lockedAttempt = await fetch(`${app.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.99',
      },
      body: JSON.stringify({ email: 'target@academy.edu', password: 'WrongPassword!' }),
    });
    assert.equal(lockedAttempt.status, 429);
    const lockedBody = (await lockedAttempt.json()) as { error: { code: string } };
    assert.equal(lockedBody.error.code, 'AUTH_RATE_LIMIT_EXCEEDED');
  } finally {
    await app.close();
  }
});

test('RBAC admin role enforcement, immutable audit_logs, and real-time SSE push events', async () => {
  const app = await startTestServer();
  try {
    const { profile: scholar, cookie: scholarCookie } = await registerScholar(app.baseUrl, {
      displayName: 'Regular Scholar',
      email: 'scholar@academy.edu',
      password: 'ScholarPassword1',
    });
    const { profile: admin, cookie: adminCookie } = await registerScholar(app.baseUrl, {
      displayName: 'Lead Admin',
      email: 'admin@academy.edu',
      password: 'AdminPassword1',
    });

    // Regular scholar denied access to admin routes (403)
    const deniedLogs = await fetch(`${app.baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Cookie: scholarCookie },
    });
    assert.equal(deniedLogs.status, 403);

    const deniedRole = await fetch(`${app.baseUrl}/api/v1/admin/profiles/${scholar.id}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: scholarCookie },
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(deniedRole.status, 403);

    // Promote admin via repository and connect an SSE subscriber to verify real-time push
    await app.repository.updateProfileRole(admin.id, 'admin');

    const controller = new AbortController();
    const sseRes = await fetch(`${app.baseUrl}/api/v1/events`, { signal: controller.signal });
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type')?.includes('text/event-stream'));

    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const readUntil = async (needle: string): Promise<string> => {
      const deadline = Date.now() + 3000;
      while (!buffer.includes(needle) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
      }
      return buffer;
    };

    await readUntil('event: connected');

    // Admin promotes scholar -> triggers audit log + real-time SSE role_changed push
    const roleRes = await fetch(`${app.baseUrl}/api/v1/admin/profiles/${scholar.id}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ role: 'admin' }),
    });
    assert.equal(roleRes.status, 200);
    const sseAfterRole = await readUntil('event: role_changed');
    assert.ok(sseAfterRole.includes(scholar.id));

    // Submitting an official ranked exam run triggers real-time SSE leaderboard_updated push
    const runRes = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: scholarCookie },
      body: JSON.stringify({
        profileId: scholar.id,
        campaignId: 'nsc-2025-p1',
        examMarksEarned: 120,
        speedPoints: 9600,
        avgSpeedPct: 80,
        equationsSolved: 40,
        accuracy: 100,
        elapsedSec: 1200,
        hintsUsed: 0,
      }),
    });
    assert.equal(runRes.status, 201);
    const sseAfterRun = await readUntil('event: leaderboard_updated');
    assert.ok(sseAfterRun.includes('"campaignId":"nsc-2025-p1"'));

    controller.abort();

    // Admin reads immutable audit log and verifies admin_role_changed was recorded
    const logsRes = await fetch(`${app.baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(logsRes.status, 200);
    const logsBody = (await logsRes.json()) as {
      logs: Array<{ action: string; targetProfileId: string | null }>;
    };
    assert.ok(
      logsBody.logs.some((l) => l.action === 'admin_role_changed' && l.targetProfileId === scholar.id),
    );
  } finally {
    await app.close();
  }
});

test('static server applies gzip compression and ETag 304 conditional caching', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyber-static-'));
  fs.writeFileSync(
    path.join(tmpDir, 'index.html'),
    `<!doctype html><html><body>${'Cyber-Exam Arena '.repeat(300)}</body></html>`,
    'utf8',
  );
  const app = await startTestServer({ staticDir: tmpDir });
  try {
    const first = await fetch(`${app.baseUrl}/`, {
      headers: { 'Accept-Encoding': 'gzip' },
    });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('content-encoding'), 'gzip');
    const etag = first.headers.get('etag');
    assert.ok(etag, 'Expected ETag header');

    const second = await fetch(`${app.baseUrl}/`, {
      headers: { 'If-None-Match': etag, 'Accept-Encoding': 'gzip' },
    });
    assert.equal(second.status, 304);
  } finally {
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Prometheus /api/v1/metrics endpoint, leaderboard cache invalidation, and non-prod PERF_TEST_SECRET', async () => {
  const app = await startTestServer({
    rateLimitMax: 2,
    rateLimitWindowMs: 60_000,
    perfTestSecret: 'local-k6-secret-xyz',
  });
  try {
    // 1. /api/v1/metrics returns Prometheus exposition format with pool, SSE, and latency metrics
    const metricsRes = await fetch(`${app.baseUrl}/api/v1/metrics`);
    assert.equal(metricsRes.status, 200);
    assert.ok(metricsRes.headers.get('content-type')?.includes('text/plain'));
    const metricsText = await metricsRes.text();
    assert.ok(metricsText.includes('cyber_pg_pool_connections{state="total"}'));
    assert.ok(metricsText.includes('cyber_sse_clients_active'));
    assert.ok(metricsText.includes('cyber_http_request_duration_ms_bucket'));

    // 2. Valid X-Perf-Bypass header bypasses rate limiter in non-production for k6 workers
    for (let i = 0; i < 4; i += 1) {
      const ok = await fetch(`${app.baseUrl}/api/v1/campaigns`, {
        headers: { 'X-Perf-Bypass': 'local-k6-secret-xyz' },
      });
      assert.equal(ok.status, 200);
    }

    // 3. Leaderboard read cache returns fresh data immediately after a new official exam run invalidates it
    const beforeLb = (await (
      await fetch(`${app.baseUrl}/api/v1/leaderboards?board=exam_mark&campaign=nsc-2025-p1`, {
        headers: { 'X-Perf-Bypass': 'local-k6-secret-xyz' },
      })
    ).json()) as { total: number };

    const { profile, cookie } = await registerScholar(app.baseUrl, {
      displayName: 'Cache Invalidator',
      email: 'cache@academy.edu',
      password: 'CachePassword1',
    });

    // 3a. Classic Arena test run is practice-only and must NOT be recorded on any leaderboard
    const classicRunRes = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-Perf-Bypass': 'local-k6-secret-xyz',
      },
      body: JSON.stringify({
        profileId: profile.id,
        campaignId: 'classic',
        examMarksEarned: 27,
        speedPoints: 2500,
        avgSpeedPct: 92,
        equationsSolved: 13,
        accuracy: 100,
        elapsedSec: 180,
        hintsUsed: 0,
      }),
    });
    assert.equal(classicRunRes.status, 200);
    const classicRunBody = (await classicRunRes.json()) as {
      recorded: boolean;
      practiceOnly: boolean;
    };
    assert.equal(classicRunBody.recorded, false);
    assert.equal(classicRunBody.practiceOnly, true);

    const classicLb = (await (
      await fetch(`${app.baseUrl}/api/v1/leaderboards?board=exam_mark&campaign=classic`, {
        headers: { 'X-Perf-Bypass': 'local-k6-secret-xyz' },
      })
    ).json()) as { total: number; rows: unknown[] };
    assert.equal(classicLb.total, 0);
    assert.equal(classicLb.rows.length, 0);

    // 3b. Official ranked NSC Paper 1 run invalidates cache and ranks #1 immediately
    const runRes = await fetch(`${app.baseUrl}/api/v1/runs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-Perf-Bypass': 'local-k6-secret-xyz',
      },
      body: JSON.stringify({
        profileId: profile.id,
        campaignId: 'nsc-2025-p1',
        examMarksEarned: 150,
        speedPoints: 14800,
        avgSpeedPct: 98,
        equationsSolved: 49,
        accuracy: 100,
        elapsedSec: 900,
        hintsUsed: 0,
      }),
    });
    assert.equal(runRes.status, 201);

    const afterLb = (await (
      await fetch(`${app.baseUrl}/api/v1/leaderboards?board=exam_mark&campaign=nsc-2025-p1`, {
        headers: { 'X-Perf-Bypass': 'local-k6-secret-xyz' },
      })
    ).json()) as { total: number; rows: Array<{ entry: { playerId: string } }> };
    assert.equal(afterLb.total, beforeLb.total + 1);
    assert.equal(afterLb.rows[0].entry.playerId, profile.id);
  } finally {
    await app.close();
  }
});
