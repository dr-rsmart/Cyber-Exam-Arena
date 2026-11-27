import { hashPassword } from './auth.ts';
import { CyberExamsDatabase } from './db.ts';
import { loadLocalEnv } from './env.ts';

loadLocalEnv();

const STRESS_PASSWORD = process.env.STRESS_PASSWORD || 'StressPass2026!';
const CAMPAIGNS = [
  { id: 'nsc-2025-p1', totalMarks: 150, maxPuzzles: 49 },
  { id: 'nsc-2025-p2', totalMarks: 150, maxPuzzles: 54 },
] as const;

const AVATARS = ['gold-crest', 'turquoise-prism', 'violet-pulse', 'emerald-grid'] as const;
const SCHOOLS = [
  'Pretoria High',
  'Blackheath High',
  'Rondebosch Boys',
  'St Marys Waverley',
  'Parktown High',
  'Crawford College',
];

function parseArgInt(flag: string, fallback: number): number {
  const match = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (!match) return fallback;
  const n = Number.parseInt(match.slice(flag.length + 1), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function assertSafeTarget(databaseUrl: string | undefined): void {
  if (!databaseUrl) return;
  const parsed = new URL(databaseUrl);
  const dbName = parsed.pathname.replace(/^\//, '').toLowerCase();
  const isPreProd = dbName.includes('pre-prod') || dbName.includes('preprod') || dbName.includes('staging');
  if (!isPreProd && (dbName.includes('_prod') || dbName.endsWith('prod') || dbName.includes('production'))) {
    console.error(
      `REFUSED: seedStress cannot run against production database "${dbName}". Target cyberexamarena_pre-prod only.`,
    );
    process.exit(1);
  }
}

async function cleanStressData(db: CyberExamsDatabase): Promise<void> {
  const start = Date.now();
  await db.transaction(async (tx) => {
    await tx.execute("DELETE FROM sessions WHERE profile_id LIKE 'stress-%'");
    await tx.execute("DELETE FROM password_reset_tokens WHERE profile_id LIKE 'stress-%'");
    await tx.execute("DELETE FROM profile_mastery WHERE profile_id LIKE 'stress-%'");
    await tx.execute("DELETE FROM profile_progress WHERE profile_id LIKE 'stress-%'");
    await tx.execute("DELETE FROM runs WHERE id LIKE 'stress-run-%' OR profile_id LIKE 'stress-%'");
    await tx.execute("DELETE FROM profiles WHERE id LIKE 'stress-%'");
    await tx.execute("DELETE FROM audit_logs WHERE actor_profile_id LIKE 'stress-%' OR target_profile_id LIKE 'stress-%'");
  });
  console.log(`Cleaned all synthetic stress-* records in ${Date.now() - start}ms.`);
}

async function seedStressData(
  db: CyberExamsDatabase,
  scholarCount: number,
  runCount: number,
): Promise<void> {
  const start = Date.now();
  console.log(
    `Seeding ${scholarCount.toLocaleString()} stress scholars & ${runCount.toLocaleString()} runs into ${db.targetLabel}...`,
  );

  const sharedHash = await hashPassword(STRESS_PASSWORD);
  const nowIso = new Date().toISOString();
  const batchSize = 500;

  // 1. Insert synthetic stress scholars in batches
  for (let offset = 1; offset <= scholarCount; offset += batchSize) {
    const end = Math.min(scholarCount, offset + batchSize - 1);
    const values: unknown[] = [];
    const tuples: string[] = [];

    for (let i = offset; i <= end; i += 1) {
      const padded = String(i).padStart(4, '0');
      const id = `stress-scholar-${padded}`;
      const displayName = `Stress Scholar ${padded}`;
      const handle = `@stress_${padded}`;
      const email = `stress-scholar-${padded}@perf.local`;
      const school = SCHOOLS[i % SCHOOLS.length];
      const avatar = AVATARS[i % AVATARS.length];
      tuples.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      values.push(
        id,
        displayName,
        handle,
        email,
        sharedHash,
        db.bool(false),
        'scholar',
        school,
        'Grade 12 · NSC',
        avatar,
        db.bool(false),
        nowIso,
        nowIso,
      );
    }

    await db.execute(
      `INSERT INTO profiles (
         id, display_name, handle, email, password_hash, must_change_password,
         role, school, grade, avatar_id, is_seeded, created_at, updated_at
       ) VALUES ${tuples.join(',')}
       ON CONFLICT (id) DO NOTHING`,
      values,
    );
  }

  // 2. Insert synthetic runs in batches
  for (let offset = 1; offset <= runCount; offset += batchSize) {
    const end = Math.min(runCount, offset + batchSize - 1);
    const values: unknown[] = [];
    const tuples: string[] = [];

    for (let i = offset; i <= end; i += 1) {
      const scholarIdx = ((i - 1) % scholarCount) + 1;
      const padded = String(scholarIdx).padStart(4, '0');
      const profileId = `stress-scholar-${padded}`;
      const camp = CAMPAIGNS[i % CAMPAIGNS.length];
      const pct = 35 + ((i * 17) % 66);
      const earned = Math.max(1, Math.round((pct / 100) * camp.totalMarks));
      const speedPct = 25 + ((i * 13) % 75);
      const speedPoints = Math.min(earned * 100, Math.round((speedPct / 100) * earned * 100));
      const solved = Math.max(1, Math.round((earned / camp.totalMarks) * camp.maxPuzzles));
      const elapsedSec = 90 + ((i * 29) % 1800);
      const recordedAt = new Date(Date.now() - (i % 10_000) * 60_000).toISOString();

      tuples.push('(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      values.push(
        `stress-run-${i}`,
        profileId,
        camp.id,
        earned,
        camp.totalMarks,
        Math.min(100, Math.round((earned / camp.totalMarks) * 100)),
        speedPoints,
        camp.totalMarks * 100,
        speedPct,
        solved,
        pct,
        elapsedSec,
        i % 4,
        db.bool(false),
        recordedAt,
      );
    }

    await db.execute(
      `INSERT INTO runs (
         id, profile_id, campaign_id, exam_marks_earned, exam_marks_total, exam_mark_pct,
         speed_points, max_speed_points, avg_speed_pct, equations_solved, accuracy,
         elapsed_sec, hints_used, is_seeded, recorded_at
       ) VALUES ${tuples.join(',')}
       ON CONFLICT (id) DO NOTHING`,
      values,
    );
  }

  // 3. Seed baseline profile_progress rows (1 per scholar)
  for (let offset = 1; offset <= scholarCount; offset += batchSize) {
    const end = Math.min(scholarCount, offset + batchSize - 1);
    const values: unknown[] = [];
    const tuples: string[] = [];

    for (let i = offset; i <= end; i += 1) {
      const padded = String(i).padStart(4, '0');
      const profileId = `stress-scholar-${padded}`;
      const bestScore = 1000 + ((i * 97) % 12000);
      tuples.push('(?, ?, ?, ?, ?)');
      values.push(profileId, 'nsc-2025-p1', bestScore, 4, nowIso);
    }

    await db.execute(
      `INSERT INTO profile_progress (profile_id, campaign_id, best_score, highest_unlocked_sector, updated_at)
       VALUES ${tuples.join(',')}
       ON CONFLICT (profile_id, campaign_id) DO NOTHING`,
      values,
    );
  }

  if (db.engine === 'postgresql') {
    await db.execute('ANALYZE profiles, runs, profile_progress, profile_mastery, sessions');
  }

  console.log(
    `Stress seed complete in ${Date.now() - start}ms -> ${scholarCount.toLocaleString()} scholars, ${runCount.toLocaleString()} runs (password: ${STRESS_PASSWORD}).`,
  );
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim() || undefined;
  const migrateDatabaseUrl = process.env.MIGRATE_DATABASE_URL?.trim() || undefined;
  assertSafeTarget(databaseUrl);
  assertSafeTarget(migrateDatabaseUrl);

  const db = await CyberExamsDatabase.connect({
    databaseUrl,
    migrateDatabaseUrl,
    dbPath: process.env.CYBER_EXAMS_DB_PATH || './data/cyber-exam-arena.sqlite',
  });

  try {
    if (process.argv.includes('--clean')) {
      await cleanStressData(db);
      return;
    }
    const scholars = parseArgInt('--scholars', 5500);
    const runs = parseArgInt('--runs', 25000);
    await seedStressData(db, scholars, runs);
  } finally {
    await db.close();
  }
}

void main();
