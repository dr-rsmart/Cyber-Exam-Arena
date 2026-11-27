import type { StorageLike } from './storage';
import { reportTelemetry } from './telemetry';
import type {
  AvatarId,
  CampaignId,
  LeaderboardBoard,
  LeaderboardEntry,
  PlayerProfile,
  RunStatsSnapshot,
} from './types';

export const STORAGE_LEADERBOARD_KEY = 'quadratic_city_leaderboard_v1';

// Practice test run ('classic') is intentionally excluded from all competitive leaderboards.
const LEADERBOARD_ELIGIBLE_CAMPAIGNS = new Set<CampaignId>(['nsc-2025-p1', 'nsc-2025-p2']);
const VALID_AVATARS = new Set<AvatarId>([
  'gold-crest',
  'turquoise-prism',
  'cobalt-shield',
  'terracotta-nova',
  'emerald-matrix',
  'violet-pulse',
]);

export const SEEDED_LEADERBOARD_ENTRIES: LeaderboardEntry[] = [
  // NSC Paper 1 contenders (150 marks, 15,000 max speed pts)
  {
    id: 'seed-p1-1',
    playerId: 'rival-lerato',
    playerName: 'Lerato Mokoena',
    playerHandle: '@lerato_m',
    school: "St Mary's Waverley",
    avatarId: 'gold-crest',
    campaignId: 'nsc-2025-p1',
    examMarksEarned: 144,
    examMarksTotal: 150,
    examMarkPct: 96,
    speedPoints: 11420,
    maxSpeedPoints: 15000,
    avgSpeedPct: 79,
    equationsSolved: 47,
    accuracy: 96,
    elapsedSec: 1720,
    hintsUsed: 1,
    recordedAt: '2026-11-18T14:20:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p1-2',
    playerId: 'rival-ethan',
    playerName: 'Ethan Naidoo',
    playerHandle: '@ethan_n',
    school: "Rondebosch Boys'",
    avatarId: 'turquoise-prism',
    campaignId: 'nsc-2025-p1',
    examMarksEarned: 138,
    examMarksTotal: 150,
    examMarkPct: 92,
    speedPoints: 12180,
    maxSpeedPoints: 15000,
    avgSpeedPct: 88,
    equationsSolved: 45,
    accuracy: 92,
    elapsedSec: 1120,
    hintsUsed: 0,
    recordedAt: '2026-11-20T09:15:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p1-3',
    playerId: 'rival-thabo',
    playerName: 'Thabo Sithole',
    playerHandle: '@thabo_s',
    school: 'King Edward VII',
    avatarId: 'cobalt-shield',
    campaignId: 'nsc-2025-p1',
    examMarksEarned: 131,
    examMarksTotal: 150,
    examMarkPct: 87,
    speedPoints: 10340,
    maxSpeedPoints: 15000,
    avgSpeedPct: 79,
    equationsSolved: 43,
    accuracy: 89,
    elapsedSec: 1640,
    hintsUsed: 2,
    recordedAt: '2026-11-21T16:40:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p1-4',
    playerId: 'rival-amara',
    playerName: 'Amara Patel',
    playerHandle: '@amara_p',
    school: "Durban Girls' College",
    avatarId: 'violet-pulse',
    campaignId: 'nsc-2025-p1',
    examMarksEarned: 122,
    examMarksTotal: 150,
    examMarkPct: 81,
    speedPoints: 9210,
    maxSpeedPoints: 15000,
    avgSpeedPct: 75,
    equationsSolved: 40,
    accuracy: 85,
    elapsedSec: 1890,
    hintsUsed: 3,
    recordedAt: '2026-11-22T11:05:00Z',
    isSeeded: true,
  },

  // NSC Paper 2 contenders (150 marks, 15,000 max speed pts)
  {
    id: 'seed-p2-1',
    playerId: 'rival-zanele',
    playerName: 'Zanele Dlamini',
    playerHandle: '@zanele_d',
    school: 'Pretoria High',
    avatarId: 'gold-crest',
    campaignId: 'nsc-2025-p2',
    examMarksEarned: 141,
    examMarksTotal: 150,
    examMarkPct: 94,
    speedPoints: 10890,
    maxSpeedPoints: 15000,
    avgSpeedPct: 77,
    equationsSolved: 51,
    accuracy: 95,
    elapsedSec: 1940,
    hintsUsed: 1,
    recordedAt: '2026-11-19T13:10:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p2-2',
    playerId: 'rival-liam',
    playerName: 'Liam van der Merwe',
    playerHandle: '@liam_vdm',
    school: 'Paul Roos Gimnasium',
    avatarId: 'emerald-matrix',
    campaignId: 'nsc-2025-p2',
    examMarksEarned: 134,
    examMarksTotal: 150,
    examMarkPct: 89,
    speedPoints: 11760,
    maxSpeedPoints: 15000,
    avgSpeedPct: 88,
    equationsSolved: 48,
    accuracy: 91,
    elapsedSec: 1245,
    hintsUsed: 0,
    recordedAt: '2026-11-21T10:30:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p2-3',
    playerId: 'rival-kofi',
    playerName: 'Kofi Mensah',
    playerHandle: '@kofi_m',
    school: "Parktown Boys'",
    avatarId: 'turquoise-prism',
    campaignId: 'nsc-2025-p2',
    examMarksEarned: 126,
    examMarksTotal: 150,
    examMarkPct: 84,
    speedPoints: 9680,
    maxSpeedPoints: 15000,
    avgSpeedPct: 77,
    equationsSolved: 45,
    accuracy: 88,
    elapsedSec: 1820,
    hintsUsed: 2,
    recordedAt: '2026-11-23T15:00:00Z',
    isSeeded: true,
  },
  {
    id: 'seed-p2-4',
    playerId: 'rival-priya',
    playerName: 'Priya Govender',
    playerHandle: '@priya_g',
    school: 'Crawford International',
    avatarId: 'terracotta-nova',
    campaignId: 'nsc-2025-p2',
    examMarksEarned: 117,
    examMarksTotal: 150,
    examMarkPct: 78,
    speedPoints: 8850,
    maxSpeedPoints: 15000,
    avgSpeedPct: 76,
    equationsSolved: 42,
    accuracy: 84,
    elapsedSec: 2010,
    hintsUsed: 4,
    recordedAt: '2026-11-24T08:45:00Z',
    isSeeded: true,
  },
];

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sanitizeEntry(raw: unknown): LeaderboardEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || typeof r.playerId !== 'string' || typeof r.playerName !== 'string') {
    return null;
  }
  if (!LEADERBOARD_ELIGIBLE_CAMPAIGNS.has(r.campaignId as CampaignId)) return null;
  const num = (v: unknown, fallback = 0): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  return {
    id: r.id,
    playerId: r.playerId,
    playerName: r.playerName.slice(0, 28),
    playerHandle: typeof r.playerHandle === 'string' ? r.playerHandle.slice(0, 22) : '@scholar',
    school: typeof r.school === 'string' ? r.school.slice(0, 36) : 'Sovereign Academy',
    avatarId: VALID_AVATARS.has(r.avatarId as AvatarId) ? (r.avatarId as AvatarId) : 'gold-crest',
    campaignId: r.campaignId as CampaignId,
    examMarksEarned: Math.round(num(r.examMarksEarned)),
    examMarksTotal: Math.max(1, Math.round(num(r.examMarksTotal, 1))),
    examMarkPct: Math.min(100, Math.round(num(r.examMarkPct))),
    speedPoints: Math.round(num(r.speedPoints)),
    maxSpeedPoints: Math.max(100, Math.round(num(r.maxSpeedPoints, 100))),
    avgSpeedPct: Math.min(100, Math.round(num(r.avgSpeedPct))),
    equationsSolved: Math.round(num(r.equationsSolved)),
    accuracy: Math.min(100, Math.round(num(r.accuracy))),
    elapsedSec: Math.round(num(r.elapsedSec)),
    hintsUsed: Math.round(num(r.hintsUsed)),
    recordedAt: typeof r.recordedAt === 'string' ? r.recordedAt : new Date().toISOString(),
    isSeeded: false,
  };
}

export function readStoredLeaderboardEntries(
  storage: StorageLike | null = getDefaultStorage(),
): LeaderboardEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeEntry)
      .filter((entry): entry is LeaderboardEntry => entry !== null);
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to read leaderboard entries', {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

const MAX_STORED_LEADERBOARD_ENTRIES = 120;

function generateRunId(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `run-${globalThis.crypto.randomUUID()}`;
  }
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Keeps the highest-ranked Exam Mark and Fastest Fingers run per (player, campaign)
 * before filling remaining quota with most recent runs so top records are never evicted.
 */
export function pruneLeaderboardEntries(
  entries: LeaderboardEntry[],
  maxEntries = MAX_STORED_LEADERBOARD_ENTRIES,
): LeaderboardEntry[] {
  if (entries.length <= maxEntries) return entries;
  const protectedIds = new Set<string>();
  const bestExam = new Map<string, LeaderboardEntry>();
  const bestSpeed = new Map<string, LeaderboardEntry>();

  for (const entry of entries) {
    const key = `${entry.playerId}::${entry.campaignId}`;
    const prevExam = bestExam.get(key);
    if (!prevExam || compareEntriesForBoard('exam_mark', entry, prevExam) < 0) {
      bestExam.set(key, entry);
    }
    const prevSpeed = bestSpeed.get(key);
    if (!prevSpeed || compareEntriesForBoard('fastest_fingers', entry, prevSpeed) < 0) {
      bestSpeed.set(key, entry);
    }
  }

  const kept: LeaderboardEntry[] = [];
  for (const entry of [...bestExam.values(), ...bestSpeed.values()]) {
    if (!protectedIds.has(entry.id)) {
      protectedIds.add(entry.id);
      kept.push(entry);
    }
  }

  for (const entry of entries) {
    if (kept.length >= maxEntries) break;
    if (!protectedIds.has(entry.id)) {
      protectedIds.add(entry.id);
      kept.push(entry);
    }
  }

  return kept.slice(0, maxEntries);
}

export function writeStoredLeaderboardEntries(
  entries: LeaderboardEntry[],
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      STORAGE_LEADERBOARD_KEY,
      JSON.stringify(pruneLeaderboardEntries(entries, MAX_STORED_LEADERBOARD_ENTRIES)),
    );
    return true;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to persist leaderboard entries', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function compareEntriesForBoard(
  board: LeaderboardBoard,
  a: LeaderboardEntry,
  b: LeaderboardEntry,
): number {
  if (board === 'exam_mark') {
    if (b.examMarkPct !== a.examMarkPct) return b.examMarkPct - a.examMarkPct;
    if (b.examMarksEarned !== a.examMarksEarned) return b.examMarksEarned - a.examMarksEarned;
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    if (b.speedPoints !== a.speedPoints) return b.speedPoints - a.speedPoints;
    return a.elapsedSec - b.elapsedSec;
  }

  // Fastest Fingers board: speed points primary, then avg speed %, then marks, then faster total time
  if (b.speedPoints !== a.speedPoints) return b.speedPoints - a.speedPoints;
  if (b.avgSpeedPct !== a.avgSpeedPct) return b.avgSpeedPct - a.avgSpeedPct;
  if (b.examMarksEarned !== a.examMarksEarned) return b.examMarksEarned - a.examMarksEarned;
  return a.elapsedSec - b.elapsedSec;
}

export interface RankedLeaderboardRow {
  rank: number;
  entry: LeaderboardEntry;
}

export function getLeaderboardRankings(
  board: LeaderboardBoard,
  campaignFilter: CampaignId | 'all' = 'all',
  storage: StorageLike | null = getDefaultStorage(),
): RankedLeaderboardRow[] {
  if (campaignFilter !== 'all' && !LEADERBOARD_ELIGIBLE_CAMPAIGNS.has(campaignFilter)) {
    return [];
  }
  const playerEntries = readStoredLeaderboardEntries(storage);
  const all = [...SEEDED_LEADERBOARD_ENTRIES, ...playerEntries].filter(
    (e) =>
      LEADERBOARD_ELIGIBLE_CAMPAIGNS.has(e.campaignId) &&
      (campaignFilter === 'all' || e.campaignId === campaignFilter),
  );

  // Keep each player's best run per campaign for the active board so a single player doesn't crowd the board
  const bestByKey = new Map<string, LeaderboardEntry>();
  for (const entry of all) {
    const key =
      campaignFilter === 'all'
        ? `${entry.playerId}::${entry.campaignId}`
        : entry.playerId;
    const prev = bestByKey.get(key);
    if (!prev || compareEntriesForBoard(board, entry, prev) < 0) {
      bestByKey.set(key, entry);
    }
  }

  const sorted = Array.from(bestByKey.values()).sort((a, b) =>
    compareEntriesForBoard(board, a, b),
  );

  return sorted.map((entry, idx) => ({
    rank: idx + 1,
    entry,
  }));
}

export interface RecordedRunRankings {
  entry: LeaderboardEntry;
  examMarkRank: number;
  fastestFingersRank: number;
  totalContenders: number;
}

export function recordRunToLeaderboard(
  profile: PlayerProfile,
  snapshot: RunStatsSnapshot,
  storage: StorageLike | null = getDefaultStorage(),
): RecordedRunRankings | null {
  if (!LEADERBOARD_ELIGIBLE_CAMPAIGNS.has(snapshot.campaignId)) {
    return null;
  }

  const entry: LeaderboardEntry = {
    id: generateRunId(),
    playerId: profile.id,
    playerName: profile.displayName,
    playerHandle: profile.handle,
    school: profile.school,
    avatarId: profile.avatarId,
    campaignId: snapshot.campaignId,
    examMarksEarned: snapshot.examMarksEarned,
    examMarksTotal: snapshot.examMarksTotal,
    examMarkPct: snapshot.examMarkPct,
    speedPoints: snapshot.score,
    maxSpeedPoints: snapshot.maxSpeedPoints,
    avgSpeedPct: snapshot.avgSpeedPct,
    equationsSolved: snapshot.equationsSolved,
    accuracy: snapshot.accuracy,
    elapsedSec: snapshot.elapsedSec,
    hintsUsed: snapshot.hintsUsed,
    recordedAt: new Date().toISOString(),
    isSeeded: false,
  };

  const existing = readStoredLeaderboardEntries(storage);
  writeStoredLeaderboardEntries([entry, ...existing], storage);

  const examRows = getLeaderboardRankings('exam_mark', snapshot.campaignId, storage);
  const speedRows = getLeaderboardRankings('fastest_fingers', snapshot.campaignId, storage);

  const examMarkRank =
    examRows.find((r) => r.entry.playerId === profile.id)?.rank ?? examRows.length;
  const fastestFingersRank =
    speedRows.find((r) => r.entry.playerId === profile.id)?.rank ?? speedRows.length;

  return {
    entry,
    examMarkRank,
    fastestFingersRank,
    totalContenders: examRows.length,
  };
}
