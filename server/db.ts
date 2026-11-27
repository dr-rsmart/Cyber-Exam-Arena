import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { Pool, type PoolClient } from 'pg';
import { SEEDED_LEADERBOARD_ENTRIES } from '../src/game/leaderboard.ts';
import { redactDatabaseUrl } from './env.ts';

export const LATEST_SCHEMA_VERSION = 5;

export type DatabaseEngine = 'postgresql' | 'sqlite';

export interface DatabaseConnectOptions {
  databaseUrl?: string;
  migrateDatabaseUrl?: string;
  dbPath?: string;
  poolMax?: number;
  onPoolError?: (err: Error) => void;
}

export interface SqlRunner {
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<void>;
}

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const POSTGRES_MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'init_core_tables_and_indices',
    sql: `
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        handle TEXT NOT NULL,
        school TEXT NOT NULL DEFAULT 'Sovereign Academy',
        grade TEXT NOT NULL DEFAULT 'Grade 12 · NSC',
        avatar_id TEXT NOT NULL DEFAULT 'gold-crest',
        is_seeded BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_profiles_handle ON profiles (handle);
      CREATE INDEX IF NOT EXISTS idx_profiles_non_seeded ON profiles (is_seeded, updated_at DESC);

      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        exam_marks_earned INTEGER NOT NULL CHECK (exam_marks_earned >= 0),
        exam_marks_total INTEGER NOT NULL CHECK (exam_marks_total >= 1),
        exam_mark_pct INTEGER NOT NULL CHECK (exam_mark_pct BETWEEN 0 AND 100),
        speed_points INTEGER NOT NULL CHECK (speed_points >= 0),
        max_speed_points INTEGER NOT NULL CHECK (max_speed_points >= 100),
        avg_speed_pct INTEGER NOT NULL CHECK (avg_speed_pct BETWEEN 0 AND 100),
        equations_solved INTEGER NOT NULL CHECK (equations_solved >= 0),
        accuracy INTEGER NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
        elapsed_sec INTEGER NOT NULL CHECK (elapsed_sec >= 0),
        hints_used INTEGER NOT NULL CHECK (hints_used >= 0),
        is_seeded BOOLEAN NOT NULL DEFAULT FALSE,
        recorded_at TIMESTAMPTZ NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_runs_exam_rank
        ON runs (campaign_id, exam_mark_pct DESC, exam_marks_earned DESC, accuracy DESC, speed_points DESC, elapsed_sec ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_speed_rank
        ON runs (campaign_id, speed_points DESC, avg_speed_pct DESC, exam_marks_earned DESC, elapsed_sec ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_profile_campaign
        ON runs (profile_id, campaign_id);

      CREATE TABLE IF NOT EXISTS profile_progress (
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
        highest_unlocked_sector INTEGER NOT NULL DEFAULT 1 CHECK (highest_unlocked_sector BETWEEN 1 AND 4),
        updated_at TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (profile_id, campaign_id)
      );

      CREATE TABLE IF NOT EXISTS profile_mastery (
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        puzzle_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('mastered', 'assisted', 'missed')),
        updated_at TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (profile_id, campaign_id, puzzle_id)
      );

      CREATE INDEX IF NOT EXISTS idx_profile_mastery_lookup
        ON profile_mastery (profile_id, campaign_id);
    `,
  },
  {
    version: 2,
    name: 'add_email_password_auth_and_sessions',
    sql: `
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_unique
        ON profiles (LOWER(email))
        WHERE email IS NOT NULL;

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_profile
        ON sessions (profile_id);

      CREATE INDEX IF NOT EXISTS idx_sessions_expires
        ON sessions (expires_at);
    `,
  },
  {
    version: 3,
    name: 'add_reset_tokens_idempotency_and_roles',
    sql: `
      ALTER TABLE profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'scholar' CHECK (role IN ('scholar', 'admin'));
      ALTER TABLE runs ADD COLUMN IF NOT EXISTS client_run_id TEXT;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_runs_profile_client_run_unique
        ON runs (profile_id, client_run_id)
        WHERE client_run_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_reset_tokens_profile
        ON password_reset_tokens (profile_id);

      CREATE INDEX IF NOT EXISTS idx_reset_tokens_expires
        ON password_reset_tokens (expires_at);
    `,
  },
  {
    version: 4,
    name: 'add_immutable_audit_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_profile_id TEXT,
        target_profile_id TEXT,
        action TEXT NOT NULL,
        details_json TEXT,
        ip_address TEXT,
        created_at TIMESTAMPTZ NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_created
        ON audit_logs (created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_audit_logs_action
        ON audit_logs (action, created_at DESC);
    `,
  },
  {
    version: 5,
    name: 'add_partition_aligned_leaderboard_indexes',
    sql: `
      CREATE INDEX IF NOT EXISTS idx_runs_partition_exam_rank
        ON runs (campaign_id, profile_id, exam_mark_pct DESC, exam_marks_earned DESC, accuracy DESC, speed_points DESC, elapsed_sec ASC, recorded_at ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_partition_speed_rank
        ON runs (campaign_id, profile_id, speed_points DESC, avg_speed_pct DESC, exam_marks_earned DESC, elapsed_sec ASC, recorded_at ASC);
    `,
  },
];

const SQLITE_MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'init_core_tables_and_indices',
    sql: `
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        handle TEXT NOT NULL,
        school TEXT NOT NULL DEFAULT 'Sovereign Academy',
        grade TEXT NOT NULL DEFAULT 'Grade 12 · NSC',
        avatar_id TEXT NOT NULL DEFAULT 'gold-crest',
        is_seeded INTEGER NOT NULL DEFAULT 0 CHECK (is_seeded IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_profiles_handle ON profiles (handle);
      CREATE INDEX IF NOT EXISTS idx_profiles_non_seeded ON profiles (is_seeded, updated_at DESC);

      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        exam_marks_earned INTEGER NOT NULL CHECK (exam_marks_earned >= 0),
        exam_marks_total INTEGER NOT NULL CHECK (exam_marks_total >= 1),
        exam_mark_pct INTEGER NOT NULL CHECK (exam_mark_pct BETWEEN 0 AND 100),
        speed_points INTEGER NOT NULL CHECK (speed_points >= 0),
        max_speed_points INTEGER NOT NULL CHECK (max_speed_points >= 100),
        avg_speed_pct INTEGER NOT NULL CHECK (avg_speed_pct BETWEEN 0 AND 100),
        equations_solved INTEGER NOT NULL CHECK (equations_solved >= 0),
        accuracy INTEGER NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
        elapsed_sec INTEGER NOT NULL CHECK (elapsed_sec >= 0),
        hints_used INTEGER NOT NULL CHECK (hints_used >= 0),
        is_seeded INTEGER NOT NULL DEFAULT 0 CHECK (is_seeded IN (0, 1)),
        recorded_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_runs_exam_rank
        ON runs (campaign_id, exam_mark_pct DESC, exam_marks_earned DESC, accuracy DESC, speed_points DESC, elapsed_sec ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_speed_rank
        ON runs (campaign_id, speed_points DESC, avg_speed_pct DESC, exam_marks_earned DESC, elapsed_sec ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_profile_campaign
        ON runs (profile_id, campaign_id);

      CREATE TABLE IF NOT EXISTS profile_progress (
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        best_score INTEGER NOT NULL DEFAULT 0 CHECK (best_score >= 0),
        highest_unlocked_sector INTEGER NOT NULL DEFAULT 1 CHECK (highest_unlocked_sector BETWEEN 1 AND 4),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (profile_id, campaign_id)
      );

      CREATE TABLE IF NOT EXISTS profile_mastery (
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        campaign_id TEXT NOT NULL CHECK (campaign_id IN ('classic', 'nsc-2025-p1', 'nsc-2025-p2')),
        puzzle_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('mastered', 'assisted', 'missed')),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (profile_id, campaign_id, puzzle_id)
      );

      CREATE INDEX IF NOT EXISTS idx_profile_mastery_lookup
        ON profile_mastery (profile_id, campaign_id);
    `,
  },
  {
    version: 2,
    name: 'add_email_password_auth_and_sessions',
    sql: `
      ALTER TABLE profiles ADD COLUMN email TEXT;
      ALTER TABLE profiles ADD COLUMN password_hash TEXT;
      ALTER TABLE profiles ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK (must_change_password IN (0, 1));

      CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_email_unique
        ON profiles (LOWER(email))
        WHERE email IS NOT NULL;

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_profile
        ON sessions (profile_id);
    `,
  },
  {
    version: 3,
    name: 'add_reset_tokens_idempotency_and_roles',
    sql: `
      ALTER TABLE profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'scholar' CHECK (role IN ('scholar', 'admin'));
      ALTER TABLE runs ADD COLUMN client_run_id TEXT;

      CREATE UNIQUE INDEX IF NOT EXISTS idx_runs_profile_client_run_unique
        ON runs (profile_id, client_run_id)
        WHERE client_run_id IS NOT NULL;

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_reset_tokens_profile
        ON password_reset_tokens (profile_id);

      CREATE INDEX IF NOT EXISTS idx_reset_tokens_expires
        ON password_reset_tokens (expires_at);
    `,
  },
  {
    version: 4,
    name: 'add_immutable_audit_logs',
    sql: `
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_profile_id TEXT,
        target_profile_id TEXT,
        action TEXT NOT NULL,
        details_json TEXT,
        ip_address TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_created
        ON audit_logs (created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_audit_logs_action
        ON audit_logs (action, created_at DESC);
    `,
  },
  {
    version: 5,
    name: 'add_partition_aligned_leaderboard_indexes',
    sql: `
      CREATE INDEX IF NOT EXISTS idx_runs_partition_exam_rank
        ON runs (campaign_id, profile_id, exam_mark_pct DESC, exam_marks_earned DESC, accuracy DESC, speed_points DESC, elapsed_sec ASC, recorded_at ASC);

      CREATE INDEX IF NOT EXISTS idx_runs_partition_speed_rank
        ON runs (campaign_id, profile_id, speed_points DESC, avg_speed_pct DESC, exam_marks_earned DESC, elapsed_sec ASC, recorded_at ASC);
    `,
  },
];

/**
 * Converts positional '?' placeholders outside single-quoted string literals to
 * PostgreSQL '$1, $2, ...' placeholders.
 */
function toPostgresPlaceholders(sql: string): string {
  let out = '';
  let paramIdx = 0;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (!inSingleQuote && ch === '?') {
      paramIdx += 1;
      out += `$${paramIdx}`;
      continue;
    }

    out += ch;
  }

  return out;
}

function normalizeSqliteParams(params: unknown[]): SQLInputValue[] {
  return params.map((value) => {
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value as SQLInputValue;
  });
}

function makePgClientRunner(client: Pool | PoolClient): SqlRunner {
  return {
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const result = await client.query(toPostgresPlaceholders(sql), params);
      return result.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T | null> {
      const result = await client.query(toPostgresPlaceholders(sql), params);
      return (result.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      await client.query(toPostgresPlaceholders(sql), params);
    },
  };
}

function makeSqliteRunner(conn: DatabaseSync): SqlRunner {
  return {
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return conn.prepare(sql).all(...normalizeSqliteParams(params)) as unknown as T[];
    },
    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = [],
    ): Promise<T | null> {
      const row = conn.prepare(sql).get(...normalizeSqliteParams(params)) as unknown as
        | T
        | undefined;
      return row ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<void> {
      conn.prepare(sql).run(...normalizeSqliteParams(params));
    },
  };
}

export class CyberExamsDatabase implements SqlRunner {
  public readonly engine: DatabaseEngine;
  public readonly targetLabel: string;
  private readonly pgPool: Pool | null;
  private readonly sqliteConn: DatabaseSync | null;
  private readonly runner: SqlRunner;
  private closed = false;

  private constructor(
    engine: DatabaseEngine,
    targetLabel: string,
    pgPool: Pool | null,
    sqliteConn: DatabaseSync | null,
  ) {
    this.engine = engine;
    this.targetLabel = targetLabel;
    this.pgPool = pgPool;
    this.sqliteConn = sqliteConn;
    this.runner = pgPool ? makePgClientRunner(pgPool) : makeSqliteRunner(sqliteConn!);
  }

  public static async connect(options: DatabaseConnectOptions = {}): Promise<CyberExamsDatabase> {
    const databaseUrl = options.databaseUrl?.trim();
    const migrateDatabaseUrl = options.migrateDatabaseUrl?.trim();
    let db: CyberExamsDatabase;

    if (databaseUrl && /^postgres(?:ql)?:\/\//i.test(databaseUrl)) {
      const attachPoolError = (pool: Pool) => {
        pool.on('error', (err) => {
          if (options.onPoolError) {
            options.onPoolError(err);
          } else {
            process.stderr.write(
              `${JSON.stringify({
                ts: new Date().toISOString(),
                level: 'error',
                event: 'pg_pool_idle_error',
                message: err.message,
              })}\n`,
            );
          }
        });
      };

      const resolvePgSsl = (url: string) =>
        /sslmode=require|\.rlwy\.net/i.test(url) ? { rejectUnauthorized: false } : undefined;

      // If a separate elevated MIGRATE_DATABASE_URL is configured, run DDL migrations on it first
      // so runtime traffic can safely run on a least-privilege role (e.g. cyberexamarena_app).
      if (migrateDatabaseUrl && /^postgres(?:ql)?:\/\//i.test(migrateDatabaseUrl)) {
        const migratePool = new Pool({
          connectionString: migrateDatabaseUrl,
          ssl: resolvePgSsl(migrateDatabaseUrl),
          max: 2,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 10_000,
        });
        attachPoolError(migratePool);
        const migrateDb = new CyberExamsDatabase(
          'postgresql',
          redactDatabaseUrl(migrateDatabaseUrl),
          migratePool,
          null,
        );
        try {
          await migratePool.query('SELECT 1');
          await migrateDb.runMigrations();
        } finally {
          await migrateDb.close();
        }
      }

      const poolMaxEnv = Number.parseInt(process.env.PG_POOL_MAX ?? '20', 10);
      const poolMax =
        options.poolMax ?? (Number.isFinite(poolMaxEnv) ? Math.max(2, Math.min(100, poolMaxEnv)) : 20);

      const pool = new Pool({
        connectionString: databaseUrl,
        ssl: resolvePgSsl(databaseUrl),
        max: poolMax,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
      attachPoolError(pool);
      // Verify connectivity immediately on startup
      await pool.query('SELECT 1');
      db = new CyberExamsDatabase('postgresql', redactDatabaseUrl(databaseUrl), pool, null);
      if (!migrateDatabaseUrl) {
        await db.runMigrations();
      }
      await db.seedRivalBenchmarks();
      return db;
    }

    const dbPath = options.dbPath ?? ':memory:';
    if (dbPath !== ':memory:') {
      const dir = path.dirname(path.resolve(dbPath));
      fs.mkdirSync(dir, { recursive: true });
    }
    const conn = new DatabaseSync(dbPath);
    conn.exec('PRAGMA foreign_keys = ON;');
    conn.exec('PRAGMA busy_timeout = 5000;');
    if (dbPath !== ':memory:') {
      conn.exec('PRAGMA journal_mode = WAL;');
      conn.exec('PRAGMA synchronous = NORMAL;');
    }
    db = new CyberExamsDatabase('sqlite', dbPath, null, conn);
    await db.runMigrations();
    await db.seedRivalBenchmarks();
    return db;
  }

  public bool(value: boolean): boolean | number {
    return this.engine === 'postgresql' ? value : value ? 1 : 0;
  }

  public maxExpr(a: string, b: string): string {
    return this.engine === 'postgresql' ? `GREATEST(${a}, ${b})` : `MAX(${a}, ${b})`;
  }

  public queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.runner.queryAll<T>(sql, params);
  }

  public queryOne<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | null> {
    return this.runner.queryOne<T>(sql, params);
  }

  public execute(sql: string, params: unknown[] = []): Promise<void> {
    return this.runner.execute(sql, params);
  }

  public async transaction<T>(fn: (tx: SqlRunner) => Promise<T>): Promise<T> {
    if (this.pgPool) {
      const client = await this.pgPool.connect();
      const txRunner = makePgClientRunner(client);
      try {
        await client.query('BEGIN');
        const result = await fn(txRunner);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback failure
        }
        throw err;
      } finally {
        client.release();
      }
    }

    const conn = this.sqliteConn!;
    conn.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(this.runner);
      conn.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        conn.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  private async runMigrations(): Promise<void> {
    const migrations = this.engine === 'postgresql' ? POSTGRES_MIGRATIONS : SQLITE_MIGRATIONS;
    const appliedAtCol = this.engine === 'postgresql' ? 'TIMESTAMPTZ' : 'TEXT';

    // Read-only fast path: allows least-privilege runtime roles (e.g. cyberexamarena_app without CREATE on schema public)
    // to boot cleanly when schema_migrations is already at LATEST_SCHEMA_VERSION.
    try {
      const existing = await this.queryOne<{ version: number | string }>(
        'SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations',
      );
      if (Number(existing?.version ?? 0) >= LATEST_SCHEMA_VERSION) {
        return;
      }
    } catch {
      // schema_migrations does not exist yet — proceed to DDL creation with elevated role
    }

    await this.execDDL(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at ${appliedAtCol} NOT NULL
      );
    `);

    const appliedRows = await this.queryAll<{ version: number | string }>(
      'SELECT version FROM schema_migrations',
    );
    const applied = new Set(appliedRows.map((row) => Number(row.version)));

    for (const migration of migrations) {
      if (applied.has(migration.version)) continue;
      if (this.pgPool) {
        const client = await this.pgPool.connect();
        try {
          await client.query('BEGIN');
          await client.query(migration.sql);
          await client.query(
            'INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, $3)',
            [migration.version, migration.name, new Date().toISOString()],
          );
          await client.query('COMMIT');
        } catch (err) {
          try {
            await client.query('ROLLBACK');
          } catch {
            // Ignore rollback failure
          }
          throw err;
        } finally {
          client.release();
        }
      } else {
        const conn = this.sqliteConn!;
        conn.exec('BEGIN IMMEDIATE');
        try {
          conn.exec(migration.sql);
          conn
            .prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
            .run(migration.version, migration.name, new Date().toISOString());
          conn.exec('COMMIT');
        } catch (err) {
          try {
            conn.exec('ROLLBACK');
          } catch {
            // Ignore rollback failure
          }
          throw err;
        }
      }
    }
  }

  private async execDDL(sql: string): Promise<void> {
    if (this.pgPool) {
      await this.pgPool.query(sql);
      return;
    }
    this.sqliteConn!.exec(sql);
  }

  private async seedRivalBenchmarks(): Promise<void> {
    const seededVal = this.bool(true);
    await this.transaction(async (tx) => {
      for (const entry of SEEDED_LEADERBOARD_ENTRIES) {
        await tx.execute(
          `INSERT INTO profiles (id, display_name, handle, school, grade, avatar_id, is_seeded, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Grade 12 · NSC', ?, ?, ?, ?)
           ON CONFLICT (id) DO NOTHING`,
          [
            entry.playerId,
            entry.playerName,
            entry.playerHandle,
            entry.school,
            entry.avatarId,
            seededVal,
            entry.recordedAt,
            entry.recordedAt,
          ],
        );

        await tx.execute(
          `INSERT INTO runs (
            id, profile_id, campaign_id, exam_marks_earned, exam_marks_total, exam_mark_pct,
            speed_points, max_speed_points, avg_speed_pct, equations_solved, accuracy,
            elapsed_sec, hints_used, is_seeded, recorded_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (id) DO NOTHING`,
          [
            entry.id,
            entry.playerId,
            entry.campaignId,
            entry.examMarksEarned,
            entry.examMarksTotal,
            entry.examMarkPct,
            entry.speedPoints,
            entry.maxSpeedPoints,
            entry.avgSpeedPct,
            entry.equationsSolved,
            entry.accuracy,
            entry.elapsedSec,
            entry.hintsUsed,
            seededVal,
            entry.recordedAt,
          ],
        );
      }
    });
  }

  public async getSchemaVersion(): Promise<number> {
    const row = await this.queryOne<{ version: number | string }>(
      'SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations',
    );
    return Number(row?.version ?? 0);
  }

  public getPoolStats(): {
    engine: DatabaseEngine;
    totalCount: number;
    idleCount: number;
    waitingCount: number;
  } {
    if (this.pgPool) {
      return {
        engine: this.engine,
        totalCount: this.pgPool.totalCount,
        idleCount: this.pgPool.idleCount,
        waitingCount: this.pgPool.waitingCount,
      };
    }
    return {
      engine: this.engine,
      totalCount: this.closed ? 0 : 1,
      idleCount: this.closed ? 0 : 1,
      waitingCount: 0,
    };
  }

  public async isHealthy(): Promise<boolean> {
    if (this.closed) return false;
    try {
      const row = await this.queryOne<{ ok: number | string }>('SELECT 1 AS ok');
      return Number(row?.ok) === 1;
    } catch {
      return false;
    }
  }

  public async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.pgPool) {
      await this.pgPool.end();
    } else if (this.sqliteConn) {
      this.sqliteConn.close();
    }
  }
}
