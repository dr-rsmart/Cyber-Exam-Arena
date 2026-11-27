import crypto from 'node:crypto';
import { isLeaderboardEligibleCampaign } from '../src/game/mathEngine.ts';
import type {
  AvatarId,
  CampaignId,
  LeaderboardBoard,
  LeaderboardEntry,
  MasteryRecord,
  PlayerProfile,
  PlayerRole,
  QuestionMastery,
  SectorId,
} from '../src/game/types.ts';
import type { CyberExamsDatabase } from './db.ts';

export interface ProfileProgressSummary {
  campaignId: CampaignId;
  bestScore: number;
  highestUnlockedSector: SectorId;
  mastery: MasteryRecord;
}

export interface ProfileStatePayload {
  profile: PlayerProfile;
  progress: Record<CampaignId, ProfileProgressSummary>;
}

export interface RecordRunPayload {
  profileId: string;
  campaignId: CampaignId;
  examMarksEarned: number;
  examMarksTotal: number;
  examMarkPct: number;
  speedPoints: number;
  maxSpeedPoints: number;
  avgSpeedPct: number;
  equationsSolved: number;
  accuracy: number;
  elapsedSec: number;
  hintsUsed: number;
  clientRunId?: string;
}

export interface RankedRunResult {
  entry: LeaderboardEntry;
  examMarkRank: number;
  fastestFingersRank: number;
  totalContenders: number;
}

export interface PaginatedLeaderboardResult {
  board: LeaderboardBoard;
  campaign: CampaignId | 'all';
  total: number;
  limit: number;
  offset: number;
  rows: Array<{ rank: number; entry: LeaderboardEntry }>;
}

interface ProfileRow {
  id: string;
  display_name: string;
  handle: string;
  email: string | null;
  role: string | null;
  school: string;
  grade: string;
  avatar_id: string;
  must_change_password: boolean | number;
  created_at: string | Date;
}

export interface AuditLogEntry {
  id: string;
  actorProfileId: string | null;
  targetProfileId: string | null;
  action: string;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

interface ProfileAuthRow extends ProfileRow {
  password_hash: string | null;
}

export interface StoredAuthProfile {
  profile: PlayerProfile;
  passwordHash: string | null;
  mustChangePassword: boolean;
}

interface LeaderboardJoinRow {
  id: string;
  profile_id: string;
  display_name: string;
  handle: string;
  school: string;
  avatar_id: string;
  campaign_id: string;
  exam_marks_earned: number | string;
  exam_marks_total: number | string;
  exam_mark_pct: number | string;
  speed_points: number | string;
  max_speed_points: number | string;
  avg_speed_pct: number | string;
  equations_solved: number | string;
  accuracy: number | string;
  elapsed_sec: number | string;
  hints_used: number | string;
  is_seeded: boolean | number;
  recorded_at: string | Date;
}

const ALL_CAMPAIGNS: CampaignId[] = ['classic', 'nsc-2025-p1', 'nsc-2025-p2'];

function toBool(value: boolean | number | null | undefined): boolean {
  return value === true || Number(value) === 1;
}

function toIsoString(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapProfileRow(row: ProfileRow): PlayerProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    handle: row.handle,
    ...(row.email ? { email: row.email } : {}),
    role: row.role === 'admin' ? 'admin' : 'scholar',
    school: row.school,
    grade: row.grade,
    avatarId: row.avatar_id as AvatarId,
    createdAt: toIsoString(row.created_at),
    ...(toBool(row.must_change_password) ? { mustChangePassword: true } : {}),
  };
}

/** Public scholar summary with PII (email), role, and auth flags stripped. */
function mapPublicProfileRow(
  row: Omit<ProfileRow, 'email' | 'role' | 'must_change_password'>,
): PlayerProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    handle: row.handle,
    school: row.school,
    grade: row.grade,
    avatarId: row.avatar_id as AvatarId,
    createdAt: toIsoString(row.created_at),
  };
}

function mapLeaderboardRow(row: LeaderboardJoinRow): LeaderboardEntry {
  return {
    id: row.id,
    playerId: row.profile_id,
    playerName: row.display_name,
    playerHandle: row.handle,
    school: row.school,
    avatarId: row.avatar_id as AvatarId,
    campaignId: row.campaign_id as CampaignId,
    examMarksEarned: Number(row.exam_marks_earned),
    examMarksTotal: Number(row.exam_marks_total),
    examMarkPct: Number(row.exam_mark_pct),
    speedPoints: Number(row.speed_points),
    maxSpeedPoints: Number(row.max_speed_points),
    avgSpeedPct: Number(row.avg_speed_pct),
    equationsSolved: Number(row.equations_solved),
    accuracy: Number(row.accuracy),
    elapsedSec: Number(row.elapsed_sec),
    hintsUsed: Number(row.hints_used),
    recordedAt: toIsoString(row.recorded_at),
    isSeeded: toBool(row.is_seeded),
  };
}

const LEADERBOARD_CACHE_TTL_MS = 3_000;

export class CyberExamsRepository {
  private readonly leaderboardCache = new Map<
    string,
    { expiresAt: number; value: PaginatedLeaderboardResult }
  >();

  constructor(private readonly db: CyberExamsDatabase) {}

  public invalidateLeaderboardCache(): void {
    this.leaderboardCache.clear();
  }

  public async listProfiles(
    limit = 50,
    offset = 0,
  ): Promise<{ profiles: PlayerProfile[]; total: number }> {
    const notSeeded = this.db.bool(false);
    const totalRow = await this.db.queryOne<{ count: number | string }>(
      'SELECT COUNT(*) AS count FROM profiles WHERE is_seeded = ?',
      [notSeeded],
    );

    const rows = await this.db.queryAll<Omit<ProfileRow, 'email' | 'role' | 'must_change_password'>>(
      `SELECT id, display_name, handle, school, grade, avatar_id, created_at
       FROM profiles
       WHERE is_seeded = ?
       ORDER BY updated_at DESC
       LIMIT ? OFFSET ?`,
      [notSeeded, limit, offset],
    );

    return {
      profiles: rows.map(mapPublicProfileRow),
      total: Number(totalRow?.count ?? 0),
    };
  }

  public async getProfileById(id: string): Promise<PlayerProfile | null> {
    const row = await this.db.queryOne<ProfileRow>(
      `SELECT id, display_name, handle, email, role, school, grade, avatar_id, must_change_password, created_at
       FROM profiles
       WHERE id = ?`,
      [id],
    );

    return row ? mapProfileRow(row) : null;
  }

  public async getProfileAuthByEmail(email: string): Promise<StoredAuthProfile | null> {
    const row = await this.db.queryOne<ProfileAuthRow>(
      `SELECT id, display_name, handle, email, role, school, grade, avatar_id, must_change_password, created_at, password_hash
       FROM profiles
       WHERE LOWER(email) = LOWER(?) AND is_seeded = ?`,
      [email.trim(), this.db.bool(false)],
    );

    if (!row) return null;
    return {
      profile: mapProfileRow(row),
      passwordHash: row.password_hash,
      mustChangePassword: toBool(row.must_change_password),
    };
  }

  public async getProfileAuthById(id: string): Promise<StoredAuthProfile | null> {
    const row = await this.db.queryOne<ProfileAuthRow>(
      `SELECT id, display_name, handle, email, role, school, grade, avatar_id, must_change_password, created_at, password_hash
       FROM profiles
       WHERE id = ? AND is_seeded = ?`,
      [id, this.db.bool(false)],
    );

    if (!row) return null;
    return {
      profile: mapProfileRow(row),
      passwordHash: row.password_hash,
      mustChangePassword: toBool(row.must_change_password),
    };
  }

  public async registerAccount(
    profile: PlayerProfile,
    email: string,
    passwordHash: string,
  ): Promise<PlayerProfile> {
    const now = new Date().toISOString();
    const createdAt = profile.createdAt || now;
    const normalizedEmail = email.trim().toLowerCase();

    await this.db.execute(
      `INSERT INTO profiles (
        id, display_name, handle, email, password_hash, must_change_password,
        school, grade, avatar_id, is_seeded, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        profile.id,
        profile.displayName,
        profile.handle,
        normalizedEmail,
        passwordHash,
        this.db.bool(false),
        profile.school,
        profile.grade,
        profile.avatarId,
        this.db.bool(false),
        createdAt,
        now,
      ],
    );

    return (
      (await this.getProfileById(profile.id)) ?? { ...profile, email: normalizedEmail, createdAt }
    );
  }

  public async updatePassword(
    profileId: string,
    passwordHash: string,
    mustChangePassword: boolean,
  ): Promise<PlayerProfile | null> {
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE profiles
       SET password_hash = ?, must_change_password = ?, updated_at = ?
       WHERE id = ? AND is_seeded = ?`,
      [passwordHash, this.db.bool(mustChangePassword), now, profileId, this.db.bool(false)],
    );

    return this.getProfileById(profileId);
  }

  public async createSession(
    profileId: string,
    tokenHash: string,
    ttlSeconds: number,
  ): Promise<void> {
    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlSeconds * 1000).toISOString();
    await this.db.execute(
      `INSERT INTO sessions (token_hash, profile_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`,
      [tokenHash, profileId, createdAt, expiresAt],
    );
  }

  public async getSessionProfile(tokenHash: string): Promise<StoredAuthProfile | null> {
    const nowIso = new Date().toISOString();
    const row = await this.db.queryOne<ProfileAuthRow>(
      `SELECT p.id, p.display_name, p.handle, p.email, p.role, p.school, p.grade, p.avatar_id,
              p.must_change_password, p.created_at, p.password_hash
       FROM sessions s
       JOIN profiles p ON p.id = s.profile_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND p.is_seeded = ?`,
      [tokenHash, nowIso, this.db.bool(false)],
    );

    if (!row) return null;
    return {
      profile: mapProfileRow(row),
      passwordHash: row.password_hash,
      mustChangePassword: toBool(row.must_change_password),
    };
  }

  public async deleteSession(tokenHash: string): Promise<void> {
    await this.db.execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
  }

  public async deleteProfileSessions(profileId: string): Promise<void> {
    await this.db.execute('DELETE FROM sessions WHERE profile_id = ?', [profileId]);
  }

  public async pruneExpiredSessions(): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.db.execute('DELETE FROM sessions WHERE expires_at <= ?', [nowIso]);
    await this.db.execute(
      'DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL',
      [nowIso],
    );
  }

  public async createPasswordResetToken(
    profileId: string,
    tokenHash: string,
    ttlSeconds: number,
  ): Promise<void> {
    const nowMs = Date.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlSeconds * 1000).toISOString();
    await this.db.transaction(async (tx) => {
      await tx.execute('DELETE FROM password_reset_tokens WHERE profile_id = ?', [profileId]);
      await tx.execute(
        `INSERT INTO password_reset_tokens (token_hash, profile_id, created_at, expires_at)
         VALUES (?, ?, ?, ?)`,
        [tokenHash, profileId, createdAt, expiresAt],
      );
    });
  }

  public async consumePasswordResetToken(tokenHash: string): Promise<StoredAuthProfile | null> {
    const nowIso = new Date().toISOString();
    const row = await this.db.queryOne<ProfileAuthRow>(
      `SELECT p.id, p.display_name, p.handle, p.email, p.role, p.school, p.grade, p.avatar_id,
              p.must_change_password, p.created_at, p.password_hash
       FROM password_reset_tokens t
       JOIN profiles p ON p.id = t.profile_id
       WHERE t.token_hash = ? AND t.expires_at > ? AND t.used_at IS NULL AND p.is_seeded = ?`,
      [tokenHash, nowIso, this.db.bool(false)],
    );
    if (!row) return null;

    await this.db.execute('UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?', [
      nowIso,
      tokenHash,
    ]);
    return {
      profile: mapProfileRow(row),
      passwordHash: row.password_hash,
      mustChangePassword: toBool(row.must_change_password),
    };
  }

  public async updateProfileRole(profileId: string, role: PlayerRole): Promise<PlayerProfile | null> {
    const now = new Date().toISOString();
    await this.db.execute(
      `UPDATE profiles
       SET role = ?, updated_at = ?
       WHERE id = ? AND is_seeded = ?`,
      [role, now, profileId, this.db.bool(false)],
    );
    return this.getProfileById(profileId);
  }

  public async recordAuditLog(entry: {
    actorProfileId?: string | null;
    targetProfileId?: string | null;
    action: string;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }): Promise<void> {
    const id = `aud-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    await this.db.execute(
      `INSERT INTO audit_logs (id, actor_profile_id, target_profile_id, action, details_json, ip_address, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entry.actorProfileId ?? null,
        entry.targetProfileId ?? null,
        entry.action,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ipAddress ?? null,
        createdAt,
      ],
    );
  }

  public async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    const rows = await this.db.queryAll<{
      id: string;
      actor_profile_id: string | null;
      target_profile_id: string | null;
      action: string;
      details_json: string | null;
      ip_address: string | null;
      created_at: string | Date;
    }>(
      `SELECT id, actor_profile_id, target_profile_id, action, details_json, ip_address, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT ?`,
      [Math.max(1, Math.min(200, limit))],
    );

    return rows.map((row) => {
      let details: Record<string, unknown> | null = null;
      if (row.details_json) {
        try {
          details = JSON.parse(row.details_json) as Record<string, unknown>;
        } catch {
          details = null;
        }
      }
      return {
        id: row.id,
        actorProfileId: row.actor_profile_id,
        targetProfileId: row.target_profile_id,
        action: row.action,
        details,
        ipAddress: row.ip_address,
        createdAt: toIsoString(row.created_at),
      };
    });
  }

  public async upsertProfile(profile: PlayerProfile): Promise<PlayerProfile> {
    const now = new Date().toISOString();
    const createdAt = profile.createdAt || now;
    await this.db.execute(
      `INSERT INTO profiles (id, display_name, handle, school, grade, avatar_id, is_seeded, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         display_name = EXCLUDED.display_name,
         handle = EXCLUDED.handle,
         school = EXCLUDED.school,
         grade = EXCLUDED.grade,
         avatar_id = EXCLUDED.avatar_id,
         updated_at = EXCLUDED.updated_at`,
      [
        profile.id,
        profile.displayName,
        profile.handle,
        profile.school,
        profile.grade,
        profile.avatarId,
        this.db.bool(false),
        createdAt,
        now,
      ],
    );

    this.invalidateLeaderboardCache();
    return (await this.getProfileById(profile.id)) ?? { ...profile, createdAt };
  }

  public async getProfileState(profileId: string): Promise<ProfileStatePayload | null> {
    const profile = await this.getProfileById(profileId);
    if (!profile) return null;

    const progressRows = await this.db.queryAll<{
      campaign_id: CampaignId;
      best_score: number | string;
      highest_unlocked_sector: number | string;
    }>(
      `SELECT campaign_id, best_score, highest_unlocked_sector
       FROM profile_progress
       WHERE profile_id = ?`,
      [profileId],
    );

    const masteryRows = await this.db.queryAll<{
      campaign_id: CampaignId;
      puzzle_id: string;
      status: QuestionMastery;
    }>(
      `SELECT campaign_id, puzzle_id, status
       FROM profile_mastery
       WHERE profile_id = ?`,
      [profileId],
    );

    const progress = {} as Record<CampaignId, ProfileProgressSummary>;
    for (const cid of ALL_CAMPAIGNS) {
      progress[cid] = {
        campaignId: cid,
        bestScore: 0,
        highestUnlockedSector: cid === 'classic' ? 1 : 4,
        mastery: {},
      };
    }

    for (const row of progressRows) {
      const target = progress[row.campaign_id];
      if (!target) continue;
      target.bestScore = Number(row.best_score);
      target.highestUnlockedSector = Math.max(
        1,
        Math.min(4, Number(row.highest_unlocked_sector)),
      ) as SectorId;
    }

    for (const row of masteryRows) {
      const target = progress[row.campaign_id];
      if (!target) continue;
      target.mastery[row.puzzle_id] = row.status;
    }

    return { profile, progress };
  }

  public async upsertProgress(
    profileId: string,
    campaignId: CampaignId,
    bestScore: number,
    highestUnlockedSector: SectorId,
  ): Promise<ProfileProgressSummary | null> {
    const profile = await this.getProfileById(profileId);
    if (!profile) return null;

    const now = new Date().toISOString();
    const maxScore = this.db.maxExpr('profile_progress.best_score', 'EXCLUDED.best_score');
    const maxSector = this.db.maxExpr(
      'profile_progress.highest_unlocked_sector',
      'EXCLUDED.highest_unlocked_sector',
    );
    await this.db.execute(
      `INSERT INTO profile_progress (profile_id, campaign_id, best_score, highest_unlocked_sector, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (profile_id, campaign_id) DO UPDATE SET
         best_score = ${maxScore},
         highest_unlocked_sector = ${maxSector},
         updated_at = EXCLUDED.updated_at`,
      [profileId, campaignId, bestScore, highestUnlockedSector, now],
    );

    return (await this.getProfileState(profileId))?.progress[campaignId] ?? null;
  }

  public async upsertMastery(
    profileId: string,
    campaignId: CampaignId,
    mastery: MasteryRecord,
  ): Promise<MasteryRecord | null> {
    const profile = await this.getProfileById(profileId);
    if (!profile) return null;

    const now = new Date().toISOString();
    // Monotonic mastery rule: 'mastered' cannot be downgraded; 'assisted' cannot be downgraded to 'missed'.
    const sql = `
      INSERT INTO profile_mastery (profile_id, campaign_id, puzzle_id, status, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (profile_id, campaign_id, puzzle_id) DO UPDATE SET
        status = CASE
          WHEN profile_mastery.status = 'mastered' THEN 'mastered'
          WHEN EXCLUDED.status = 'mastered' THEN 'mastered'
          WHEN profile_mastery.status = 'assisted' AND EXCLUDED.status = 'missed' THEN 'assisted'
          ELSE EXCLUDED.status
        END,
        updated_at = EXCLUDED.updated_at
    `;

    await this.db.transaction(async (tx) => {
      for (const [puzzleId, status] of Object.entries(mastery)) {
        await tx.execute(sql, [profileId, campaignId, puzzleId, status, now]);
      }
    });

    return (await this.getProfileState(profileId))?.progress[campaignId]?.mastery ?? {};
  }

  private async getExactProfileRank(
    board: LeaderboardBoard,
    campaignId: CampaignId,
    profileId: string,
  ): Promise<{ rank: number; total: number }> {
    const orderClause =
      board === 'exam_mark'
        ? 'r.exam_mark_pct DESC, r.exam_marks_earned DESC, r.accuracy DESC, r.speed_points DESC, r.elapsed_sec ASC, r.recorded_at ASC'
        : 'r.speed_points DESC, r.avg_speed_pct DESC, r.exam_marks_earned DESC, r.elapsed_sec ASC, r.recorded_at ASC';

    const row = await this.db.queryOne<{ rank: number | string; total: number | string }>(
      `WITH best_runs AS (
         SELECT
           r.profile_id,
           r.exam_mark_pct,
           r.exam_marks_earned,
           r.accuracy,
           r.speed_points,
           r.avg_speed_pct,
           r.elapsed_sec,
           r.recorded_at,
           ROW_NUMBER() OVER (PARTITION BY r.profile_id ORDER BY ${orderClause}) AS rn
         FROM runs r
         WHERE r.campaign_id = ?
       ),
       ranked AS (
         SELECT
           r.profile_id,
           ROW_NUMBER() OVER (ORDER BY ${orderClause}) AS rank,
           COUNT(*) OVER () AS total
         FROM best_runs r
         WHERE r.rn = 1
       )
       SELECT rank, total FROM ranked WHERE profile_id = ?`,
      [campaignId, profileId],
    );

    if (row) {
      return { rank: Number(row.rank), total: Number(row.total) };
    }
    const countRow = await this.db.queryOne<{ total: number | string }>(
      'SELECT COUNT(DISTINCT profile_id) AS total FROM runs WHERE campaign_id = ?',
      [campaignId],
    );
    const total = Number(countRow?.total ?? 0);
    return { rank: total, total };
  }

  public async recordRun(payload: RecordRunPayload): Promise<RankedRunResult | null> {
    if (!isLeaderboardEligibleCampaign(payload.campaignId)) {
      return null;
    }

    const profile = await this.getProfileById(payload.profileId);
    if (!profile) return null;

    // Idempotency guard: if this client_run_id was already recorded for this scholar, return it cleanly.
    if (payload.clientRunId) {
      const existing = await this.db.queryOne<LeaderboardJoinRow>(
        `SELECT
          r.id, r.profile_id, p.display_name, p.handle, p.school, p.avatar_id,
          r.campaign_id, r.exam_marks_earned, r.exam_marks_total, r.exam_mark_pct,
          r.speed_points, r.max_speed_points, r.avg_speed_pct, r.equations_solved,
          r.accuracy, r.elapsed_sec, r.hints_used, r.is_seeded, r.recorded_at
         FROM runs r
         JOIN profiles p ON p.id = r.profile_id
         WHERE r.profile_id = ? AND r.client_run_id = ?`,
        [payload.profileId, payload.clientRunId],
      );
      if (existing) {
        const [examRank, speedRank] = await Promise.all([
          this.getExactProfileRank('exam_mark', existing.campaign_id as CampaignId, payload.profileId),
          this.getExactProfileRank(
            'fastest_fingers',
            existing.campaign_id as CampaignId,
            payload.profileId,
          ),
        ]);
        return {
          entry: mapLeaderboardRow(existing),
          examMarkRank: examRank.rank,
          fastestFingersRank: speedRank.rank,
          totalContenders: examRank.total,
        };
      }
    }

    const runId = `run-${crypto.randomUUID()}`;
    const recordedAt = new Date().toISOString();
    const maxScore = this.db.maxExpr('profile_progress.best_score', 'EXCLUDED.best_score');

    await this.db.transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO runs (
          id, profile_id, campaign_id, exam_marks_earned, exam_marks_total, exam_mark_pct,
          speed_points, max_speed_points, avg_speed_pct, equations_solved, accuracy,
          elapsed_sec, hints_used, is_seeded, recorded_at, client_run_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          runId,
          payload.profileId,
          payload.campaignId,
          payload.examMarksEarned,
          payload.examMarksTotal,
          payload.examMarkPct,
          payload.speedPoints,
          payload.maxSpeedPoints,
          payload.avgSpeedPct,
          payload.equationsSolved,
          payload.accuracy,
          payload.elapsedSec,
          payload.hintsUsed,
          this.db.bool(false),
          recordedAt,
          payload.clientRunId ?? null,
        ],
      );

      await tx.execute(
        `INSERT INTO profile_progress (profile_id, campaign_id, best_score, highest_unlocked_sector, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (profile_id, campaign_id) DO UPDATE SET
           best_score = ${maxScore},
           updated_at = EXCLUDED.updated_at`,
        [
          payload.profileId,
          payload.campaignId,
          payload.speedPoints,
          payload.campaignId === 'classic' ? 1 : 4,
          recordedAt,
        ],
      );
    });

    this.invalidateLeaderboardCache();

    const [examRank, speedRank] = await Promise.all([
      this.getExactProfileRank('exam_mark', payload.campaignId, payload.profileId),
      this.getExactProfileRank('fastest_fingers', payload.campaignId, payload.profileId),
    ]);

    const entry: LeaderboardEntry = {
      id: runId,
      playerId: profile.id,
      playerName: profile.displayName,
      playerHandle: profile.handle,
      school: profile.school,
      avatarId: profile.avatarId,
      campaignId: payload.campaignId,
      examMarksEarned: payload.examMarksEarned,
      examMarksTotal: payload.examMarksTotal,
      examMarkPct: payload.examMarkPct,
      speedPoints: payload.speedPoints,
      maxSpeedPoints: payload.maxSpeedPoints,
      avgSpeedPct: payload.avgSpeedPct,
      equationsSolved: payload.equationsSolved,
      accuracy: payload.accuracy,
      elapsedSec: payload.elapsedSec,
      hintsUsed: payload.hintsUsed,
      recordedAt,
      isSeeded: false,
    };

    return {
      entry,
      examMarkRank: examRank.rank,
      fastestFingersRank: speedRank.rank,
      totalContenders: examRank.total,
    };
  }

  public async getLeaderboard(
    board: LeaderboardBoard,
    campaignFilter: CampaignId | 'all' = 'all',
    limit = 50,
    offset = 0,
  ): Promise<PaginatedLeaderboardResult> {
    if (campaignFilter !== 'all' && !isLeaderboardEligibleCampaign(campaignFilter)) {
      return {
        board,
        campaign: campaignFilter,
        total: 0,
        limit,
        offset,
        rows: [],
      };
    }

    const cacheKey = `${board}|${campaignFilter}|${limit}|${offset}`;
    const now = Date.now();
    const cached = this.leaderboardCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }

    const orderClause =
      board === 'exam_mark'
        ? 'r.exam_mark_pct DESC, r.exam_marks_earned DESC, r.accuracy DESC, r.speed_points DESC, r.elapsed_sec ASC, r.recorded_at ASC'
        : 'r.speed_points DESC, r.avg_speed_pct DESC, r.exam_marks_earned DESC, r.elapsed_sec ASC, r.recorded_at ASC';

    const whereClause =
      campaignFilter === 'all' ? "WHERE r.campaign_id != 'classic'" : 'WHERE r.campaign_id = ?';
    const partitionClause =
      campaignFilter === 'all'
        ? 'PARTITION BY r.profile_id, r.campaign_id'
        : 'PARTITION BY r.profile_id';

    const countSql = `
      WITH best_runs AS (
        SELECT
          r.id,
          ROW_NUMBER() OVER (${partitionClause} ORDER BY ${orderClause}) AS rn
        FROM runs r
        ${whereClause}
      )
      SELECT COUNT(*) AS count FROM best_runs WHERE rn = 1
    `;

    const querySql = `
      WITH best_runs AS (
        SELECT
          r.*,
          ROW_NUMBER() OVER (${partitionClause} ORDER BY ${orderClause}) AS rn
        FROM runs r
        ${whereClause}
      )
      SELECT
        r.id, r.profile_id, p.display_name, p.handle, p.school, p.avatar_id,
        r.campaign_id, r.exam_marks_earned, r.exam_marks_total, r.exam_mark_pct,
        r.speed_points, r.max_speed_points, r.avg_speed_pct, r.equations_solved,
        r.accuracy, r.elapsed_sec, r.hints_used, r.is_seeded, r.recorded_at
      FROM best_runs r
      JOIN profiles p ON p.id = r.profile_id
      WHERE r.rn = 1
      ORDER BY ${orderClause}
      LIMIT ? OFFSET ?
    `;

    const totalRow = await this.db.queryOne<{ count: number | string }>(
      countSql,
      campaignFilter === 'all' ? [] : [campaignFilter],
    );

    const rows = await this.db.queryAll<LeaderboardJoinRow>(
      querySql,
      campaignFilter === 'all' ? [limit, offset] : [campaignFilter, limit, offset],
    );

    const result: PaginatedLeaderboardResult = {
      board,
      campaign: campaignFilter,
      total: Number(totalRow?.count ?? 0),
      limit,
      offset,
      rows: rows.map((row, idx) => ({
        rank: offset + idx + 1,
        entry: mapLeaderboardRow(row),
      })),
    };

    if (this.leaderboardCache.size > 64) {
      this.leaderboardCache.clear();
    }
    this.leaderboardCache.set(cacheKey, {
      expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
      value: result,
    });
    return result;
  }
}
