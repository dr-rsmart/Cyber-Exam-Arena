import fs from 'node:fs';
import path from 'node:path';
import { CyberExamsDatabase } from './db.ts';
import { loadLocalEnv } from './env.ts';

loadLocalEnv();

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
  const migrateDatabaseUrl = process.env.MIGRATE_DATABASE_URL?.trim() || undefined;
  const dbPath = process.env.CYBER_EXAMS_DB_PATH || './data/cyber-exam-arena.sqlite';

  const db = await CyberExamsDatabase.connect({ databaseUrl, migrateDatabaseUrl, dbPath });
  try {
    const schemaVersion = await db.getSchemaVersion();
    const tables = [
      'profiles',
      'runs',
      'profile_progress',
      'profile_mastery',
      'audit_logs',
    ] as const;

    const snapshot: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      engine: db.engine,
      target: db.targetLabel,
      schemaVersion,
      tables: {} as Record<string, unknown[]>,
    };

    const tableData = snapshot.tables as Record<string, unknown[]>;
    for (const table of tables) {
      // Omit sensitive password hashes from portable backups
      const sql =
        table === 'profiles'
          ? 'SELECT id, display_name, handle, email, role, school, grade, avatar_id, is_seeded, created_at, updated_at FROM profiles ORDER BY created_at ASC'
          : `SELECT * FROM ${table}`;
      tableData[table] = await db.queryAll(sql);
    }

    const backupDir = path.resolve(process.cwd(), 'data', 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outFile = path.join(backupDir, `cyberexamarena-backup-${stamp}.json`);
    fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');

    console.log(`Backup written -> ${outFile}`);
    for (const table of tables) {
      console.log(`  - ${table.padEnd(18)} ${tableData[table].length} row(s)`);
    }
  } finally {
    await db.close();
  }
}

void main();
