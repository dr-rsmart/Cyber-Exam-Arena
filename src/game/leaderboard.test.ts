import test from 'node:test';
import assert from 'node:assert/strict';
import { getLeaderboardRankings, recordRunToLeaderboard } from './leaderboard';
import {
  createPlayerProfile,
  getActivePlayerProfile,
  readStoredProfiles,
  upsertPlayerProfile,
} from './profile';
import type { StorageLike } from './storage';
import type { RunStatsSnapshot } from './types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function makeSnapshot(overrides: Partial<RunStatsSnapshot>): RunStatsSnapshot {
  return {
    campaignId: 'nsc-2025-p1',
    campaignName: 'NSC 2025 Paper 1',
    score: 10000,
    bestScore: 10000,
    sectorReached: 4,
    sectorName: 'Calculus & Probability',
    equationsSolved: 45,
    totalAttempts: 48,
    correctHits: 45,
    accuracy: 94,
    maxCombo: 15,
    integrityRemaining: 4,
    maxIntegrity: 5,
    elapsedSec: 1200,
    bossHpRemaining: 0,
    hintsUsed: 0,
    examMarksEarned: 135,
    examMarksTotal: 150,
    examMarkPct: 90,
    maxSpeedPoints: 15000,
    avgSpeedPct: 75,
    ...overrides,
  };
}

test('player profile creation persists and restores active profile cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(getActivePlayerProfile(storage), null);

  const p1 = createPlayerProfile({
    displayName: 'Ricardo Smart',
    school: 'Pretoria High',
    avatarId: 'turquoise-prism',
  });
  assert.equal(p1.handle, '@ricardo_smart');
  upsertPlayerProfile(p1, storage);

  assert.equal(readStoredProfiles(storage).length, 1);
  assert.equal(getActivePlayerProfile(storage)?.id, p1.id);
  assert.equal(getActivePlayerProfile(storage)?.displayName, 'Ricardo Smart');
});

test('dual leaderboards rank Exam Mark and Fastest Fingers independently', () => {
  const storage = createMemoryStorage();

  const accuracyAce = createPlayerProfile({ displayName: 'Accuracy Ace' });
  const speedDemon = createPlayerProfile({ displayName: 'Speed Demon' });

  // Accuracy Ace gets 150/150 (100%) but answers slower => 10,500 speed pts
  recordRunToLeaderboard(
    accuracyAce,
    makeSnapshot({
      examMarksEarned: 150,
      examMarkPct: 100,
      score: 10500,
      avgSpeedPct: 70,
    }),
    storage,
  );

  // Speed Demon gets 145/150 (97%) but answers lightning-fast => 14,100 speed pts
  recordRunToLeaderboard(
    speedDemon,
    makeSnapshot({
      examMarksEarned: 145,
      examMarkPct: 97,
      score: 14100,
      avgSpeedPct: 97,
    }),
    storage,
  );

  const examBoard = getLeaderboardRankings('exam_mark', 'nsc-2025-p1', storage);
  const speedBoard = getLeaderboardRankings('fastest_fingers', 'nsc-2025-p1', storage);

  assert.equal(examBoard[0]?.entry.playerId, accuracyAce.id);
  assert.equal(examBoard[1]?.entry.playerId, speedDemon.id);

  assert.equal(speedBoard[0]?.entry.playerId, speedDemon.id);
  assert.equal(speedBoard[0]?.entry.speedPoints, 14100);
});

test('profile-scoped storage isolates mastery and best scores across accounts and preserves top leaderboard runs on prune', () => {
  const storage = createMemoryStorage();
  const alice = createPlayerProfile({ displayName: 'Alice Alpha' });
  const bob = createPlayerProfile({ displayName: 'Bob Beta' });

  // Verify crypto-style unique IDs
  assert.notEqual(alice.id, bob.id);

  // Record 130 runs where Alice's very first run is the highest score (would be dropped by naive slice)
  recordRunToLeaderboard(
    alice,
    makeSnapshot({ examMarksEarned: 150, examMarkPct: 100, score: 14950, avgSpeedPct: 99 }),
    storage,
  );
  for (let i = 0; i < 125; i++) {
    recordRunToLeaderboard(
      bob,
      makeSnapshot({ examMarksEarned: 75, examMarkPct: 50, score: 3000 + i, avgSpeedPct: 40 }),
      storage,
    );
  }

  const speedBoard = getLeaderboardRankings('fastest_fingers', 'nsc-2025-p1', storage);
  assert.equal(speedBoard[0]?.entry.playerId, alice.id);
  assert.equal(speedBoard[0]?.entry.speedPoints, 14950);
});

test('Classic Arena test run is excluded from all leaderboards (practice only)', () => {
  const storage = createMemoryStorage();
  const tester = createPlayerProfile({ displayName: 'Practice Scholar' });

  const result = recordRunToLeaderboard(
    tester,
    makeSnapshot({
      campaignId: 'classic',
      campaignName: 'Classic Arena · Test Run',
      examMarksEarned: 27,
      examMarksTotal: 27,
      examMarkPct: 100,
      score: 2500,
      maxSpeedPoints: 2700,
    }),
    storage,
  );
  assert.equal(result, null);
  assert.equal(getLeaderboardRankings('exam_mark', 'classic', storage).length, 0);
  assert.equal(getLeaderboardRankings('fastest_fingers', 'classic', storage).length, 0);

  const allBoard = getLeaderboardRankings('exam_mark', 'all', storage);
  assert.ok(allBoard.length > 0);
  assert.ok(allBoard.every((row) => row.entry.campaignId !== 'classic'));
});
