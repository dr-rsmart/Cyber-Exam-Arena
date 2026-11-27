import { CyberExamsDatabase, LATEST_SCHEMA_VERSION } from './db.ts';
import { loadLocalEnv } from './env.ts';

loadLocalEnv();

async function main() {
  console.log('='.repeat(60));
  console.log('Cyber-Exam Arena Database Health & Schema Verification');
  console.log('='.repeat(60));

  const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
  const migrateDatabaseUrl = process.env.MIGRATE_DATABASE_URL?.trim() || undefined;
  const dbPath = process.env.CYBER_EXAMS_DB_PATH || './data/cyber-exam-arena.sqlite';
  const start = Date.now();
  const db = await CyberExamsDatabase.connect({ databaseUrl, migrateDatabaseUrl, dbPath });

  let passed = true;
  try {
    const latency = Date.now() - start;
    console.log(`\n[1/4] Connected (${db.engine}) in ${latency}ms`);
    console.log(`   Target:   ${db.targetLabel}`);

    if (db.engine === 'postgresql') {
      const info = await db.queryOne<{ db: string; usr: string; ver: string }>(
        'SELECT current_database() AS db, current_user AS usr, version() AS ver',
      );
      if (info) {
        console.log(`   Database: ${info.db}`);
        console.log(`   User:     ${info.usr}`);
        console.log(`   Version:  ${info.ver.split(' on ')[0]}`);
      }
    }

    const version = await db.getSchemaVersion();
    console.log(`\n[2/4] Schema version: v${version} (expected v${LATEST_SCHEMA_VERSION})`);
    if (version !== LATEST_SCHEMA_VERSION) {
      console.error('   ✗ Schema version mismatch');
      passed = false;
    }

    console.log('\n[3/4] Table record counts:');
    const tables = [
      'profiles',
      'runs',
      'profile_progress',
      'profile_mastery',
      'sessions',
      'password_reset_tokens',
      'audit_logs',
    ];
    for (const table of tables) {
      const row = await db.queryOne<{ count: number | string }>(`SELECT COUNT(*) AS count FROM ${table}`);
      console.log(`   ✓ ${table.padEnd(20)} ${Number(row?.count ?? 0)} row(s)`);
    }

    console.log('\n[4/4] Auth & index integrity:');
    if (db.engine === 'postgresql') {
      const idx = await db.queryOne<{ indexname: string; indexdef: string }>(
        `SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'profiles' AND indexname = 'idx_profiles_email_unique'`,
      );
      if (idx) {
        console.log(`   ✓ Partial unique email index active: ${idx.indexname}`);
      } else {
        console.error('   ✗ Missing idx_profiles_email_unique index');
        passed = false;
      }
    } else {
      console.log('   ✓ SQLite fallback mode active');
    }

    const realProfiles = await db.queryOne<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM profiles WHERE is_seeded = ?',
      [db.bool(false)],
    );
    console.log(`   ✓ Registered scholar accounts: ${Number(realProfiles?.count ?? 0)}`);
  } catch (err) {
    console.error('\n✗ Database verification failed:', err);
    passed = false;
  } finally {
    await db.close();
  }

  console.log('\n' + '='.repeat(60));
  console.log(passed ? 'VERDICT: DATABASE READY' : 'VERDICT: DATABASE CHECKS FAILED');
  console.log('='.repeat(60));
  process.exit(passed ? 0 : 1);
}

void main();
