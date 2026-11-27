import { LATEST_SCHEMA_VERSION } from './db.ts';

export const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'Cyber-Exam Arena — The Quadratic City (Mathematics) API',
    version: '1.0.0',
    description:
      'Versioned REST + SSE API for Cyber-Exam Arena (Mathematics Realm: The Quadratic City), powering authentication, monotonic progress/mastery sync, official ranked exam leaderboards (excluding practice test runs), RBAC admin audit logs, and Prometheus observability.',
  },
  servers: [{ url: '/api/v1', description: 'API v1 base path' }],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: 'apiKey',
        in: 'cookie',
        name: 'cyber_exam_arena_session',
        description: 'HttpOnly SameSite=Lax persistent session cookie (30-day TTL).',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message', 'requestId'],
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              requestId: { type: 'string' },
              details: { type: 'object', additionalProperties: { type: 'string' } },
            },
          },
        },
      },
      PublicScholar: {
        type: 'object',
        required: ['id', 'displayName', 'handle', 'school', 'grade', 'avatarId', 'createdAt'],
        properties: {
          id: { type: 'string' },
          displayName: { type: 'string' },
          handle: { type: 'string' },
          school: { type: 'string' },
          grade: { type: 'string' },
          avatarId: { type: 'string' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      AuthenticatedScholar: {
        allOf: [
          { $ref: '#/components/schemas/PublicScholar' },
          {
            type: 'object',
            properties: {
              email: { type: 'string', format: 'email' },
              role: { type: 'string', enum: ['scholar', 'admin'] },
              mustChangePassword: { type: 'boolean' },
            },
          },
        ],
      },
      RunSubmission: {
        type: 'object',
        required: [
          'campaignId',
          'examMarksEarned',
          'speedPoints',
          'avgSpeedPct',
          'equationsSolved',
          'accuracy',
          'elapsedSec',
          'hintsUsed',
        ],
        properties: {
          profileId: { type: 'string' },
          clientRunId: { type: 'string' },
          campaignId: { type: 'string', enum: ['classic', 'nsc-2025-p1', 'nsc-2025-p2'] },
          examMarksEarned: { type: 'integer', minimum: 0, maximum: 150 },
          speedPoints: { type: 'integer', minimum: 0, maximum: 15000 },
          avgSpeedPct: { type: 'integer', minimum: 0, maximum: 100 },
          equationsSolved: { type: 'integer', minimum: 0, maximum: 54 },
          accuracy: { type: 'integer', minimum: 0, maximum: 100 },
          elapsedSec: { type: 'integer', minimum: 0, maximum: 86400 },
          hintsUsed: { type: 'integer', minimum: 0, maximum: 500 },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Liveness probe',
        responses: { '200': { description: 'Service is live' } },
      },
    },
    '/ready': {
      get: {
        summary: `Database connectivity & migration readiness probe (schema v${LATEST_SCHEMA_VERSION})`,
        responses: {
          '200': { description: 'Database connected and schema current' },
          '503': { description: 'Database unavailable or schema outdated' },
        },
      },
    },
    '/metrics': {
      get: {
        summary: 'Prometheus exposition metrics (latency histograms, PG pool, SSE clients, event loop lag)',
        responses: { '200': { description: 'Prometheus text/plain exposition payload' } },
      },
    },
    '/openapi.json': {
      get: {
        summary: 'OpenAPI 3.1 contract document',
        responses: { '200': { description: 'OpenAPI 3.1 JSON schema' } },
      },
    },
    '/events': {
      get: {
        summary: 'Server-Sent Events real-time stream (leaderboard_updated, profile_updated, role_changed)',
        parameters: [
          {
            name: 'once',
            in: 'query',
            schema: { type: 'string', enum: ['1'] },
            description: 'Optional handshake-only mode for load/health probes.',
          },
        ],
        responses: {
          '200': { description: 'text/event-stream live event stream' },
          '503': { description: 'Max SSE client capacity reached' },
        },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Restore persistent authenticated session',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Current session state' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register scholar account with email & async scrypt-hashed password',
        responses: {
          '201': { description: 'Account created and HttpOnly session cookie issued' },
          '409': { description: 'Email already registered' },
          '429': { description: 'Auth rate limit exceeded' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate scholar with email & password (per-IP & per-email rate limited)',
        responses: {
          '200': { description: 'Authenticated and session cookie issued' },
          '401': { description: 'Invalid credentials' },
          '429': { description: 'Auth rate limit exceeded' },
        },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Revoke active session and clear HttpOnly cookie',
        responses: { '200': { description: 'Signed out' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        summary: 'Initiate password reset (tokenized in production; dev Password123 when ALLOW_DEV_PASSWORD_RESET=true)',
        responses: { '200': { description: 'Reset initiated' } },
      },
    },
    '/auth/change-password': {
      post: {
        summary: 'Update password using resetToken or current/temporary password',
        responses: {
          '200': { description: 'Password updated and fresh session issued' },
          '401': { description: 'Invalid current password or expired reset token' },
        },
      },
    },
    '/campaigns': {
      get: {
        summary: 'List registered campaigns and canonical mark totals',
        responses: { '200': { description: 'Campaign registry' } },
      },
    },
    '/leaderboards': {
      get: {
        summary: 'Paginated dual leaderboards (3s invalidating read cache)',
        parameters: [
          { name: 'board', in: 'query', schema: { type: 'string', enum: ['exam_mark', 'fastest_fingers'] } },
          { name: 'campaign', in: 'query', schema: { type: 'string', enum: ['all', 'classic', 'nsc-2025-p1', 'nsc-2025-p2'] } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 10000 } },
        ],
        responses: { '200': { description: 'Ranked leaderboard rows' } },
      },
    },
    '/profiles': {
      get: {
        summary: 'Public scholar directory (PII email & role stripped)',
        responses: { '200': { description: 'Paginated PublicScholar list' } },
      },
      post: {
        summary: 'Update authenticated scholar profile',
        security: [{ sessionCookie: [] }],
        responses: {
          '200': { description: 'Profile updated' },
          '401': { description: 'Authentication required' },
        },
      },
    },
    '/profiles/{id}': {
      get: {
        summary: 'Get authenticated scholar state (strict ownership check)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Profile & progress' }, '401': { description: 'Unauthenticated' }, '403': { description: 'Forbidden (IDOR)' } },
      },
      put: {
        summary: 'Update authenticated scholar profile (strict ownership check)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Updated profile' }, '401': { description: 'Unauthenticated' }, '403': { description: 'Forbidden (IDOR)' } },
      },
    },
    '/profiles/{id}/progress': {
      get: {
        summary: 'Pull authoritative per-campaign best scores, sector unlocks, and mastery',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'ProfileStatePayload' }, '401': { description: 'Unauthenticated' }, '403': { description: 'Forbidden' } },
      },
    },
    '/profiles/{id}/progress/{campaignId}': {
      put: {
        summary: 'Monotonic best-score and sector-unlock sync',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Progress updated' }, '401': { description: 'Unauthenticated' }, '403': { description: 'Forbidden' } },
      },
    },
    '/profiles/{id}/mastery/{campaignId}': {
      put: {
        summary: 'Monotonic puzzle mastery sync (validates canonical puzzle IDs)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Mastery updated' }, '422': { description: 'Unknown puzzle ID' } },
      },
    },
    '/runs': {
      post: {
        summary: 'Submit anti-tamper validated game run (supports Idempotency-Key deduplication)',
        security: [{ sessionCookie: [] }],
        parameters: [
          { name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/RunSubmission' } },
          },
        },
        responses: {
          '201': { description: 'Run recorded with exact Exam Mark & Fastest Fingers ranks' },
          '401': { description: 'Unauthenticated' },
          '403': { description: 'Forbidden (cross-account run)' },
          '422': { description: 'Score integrity violation' },
        },
      },
    },
    '/admin/profiles/{id}/role': {
      put: {
        summary: 'Update scholar role (admin RBAC only; writes audit_logs + broadcasts SSE role_changed)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Role updated' }, '403': { description: 'Admin role required' } },
      },
    },
    '/admin/audit-logs': {
      get: {
        summary: 'List recent immutable security & admin audit entries (admin RBAC only)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Audit log entries' }, '403': { description: 'Admin role required' } },
      },
    },
  },
} as const;
