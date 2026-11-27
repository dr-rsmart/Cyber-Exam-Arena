import test from 'node:test';
import assert from 'node:assert/strict';
import './mathEngine'; // ensures built-in campaigns are registered
import {
  getLastSectorId,
  getNextSectorId,
  isLastSector,
  listCampaignPacks,
  resolveCampaignId,
} from './campaignRegistry';
import { createInitialGameState, fireAtSlot, startGameRun, tickTimer } from './gameState';
import { buildPuzzle } from './mathEngine';
import {
  readStoredBestScore,
  readStoredMastery,
  readStoredUnlockedSector,
  sanitizeMasteryRecord,
  writeStoredBestScore,
  writeStoredMastery,
  type StorageLike,
} from './storage';
import { registerTelemetrySink, type TelemetryEvent } from './telemetry';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('CampaignRegistry contract: every registered pack has valid sectors, unique IDs, and 6-option puzzles', () => {
  const packs = listCampaignPacks();
  assert.ok(packs.length >= 3, 'Expected at least 3 registered campaign packs');

  for (const pack of packs) {
    assert.ok(pack.sectorOrder.length > 0);
    const seenPuzzleIds = new Set<string>();

    for (const sectorId of pack.sectorOrder) {
      const sectorCfg = pack.config.sectors[sectorId];
      assert.ok(sectorCfg, `Missing sector config ${sectorId} in ${pack.id}`);
      const bank = pack.puzzles[sectorId];
      assert.ok(bank && bank.length > 0, `Empty puzzle bank for ${pack.id} sector ${sectorId}`);

      for (let idx = 0; idx < bank.length; idx++) {
        const tpl = bank[idx];
        assert.ok(!seenPuzzleIds.has(tpl.id), `Duplicate puzzle id ${tpl.id} in ${pack.id}`);
        seenPuzzleIds.add(tpl.id);
        assert.ok(tpl.answers.length >= 1, `Puzzle ${tpl.id} must have at least 1 answer`);
        assert.ok(tpl.hintSteps.length >= 1, `Puzzle ${tpl.id} must have at least 1 hint step`);

        const built = buildPuzzle(sectorId, idx, 0, pack.id);
        assert.equal(built.options.length, 6);
        const labels = new Set(built.options.map((o) => o.label));
        assert.equal(labels.size, 6, `Puzzle ${tpl.id} produced duplicate option labels`);
      }
    }

    const last = getLastSectorId(pack.id);
    assert.equal(isLastSector(pack.id, last), true);
    assert.equal(getNextSectorId(pack.id, last), last);
  }

  assert.equal(resolveCampaignId('p1'), 'nsc-2025-p1');
  assert.equal(resolveCampaignId('p2'), 'nsc-2025-p2');
  assert.equal(resolveCampaignId('unknown-pack'), 'classic');
});

test('storage boundary sanitizes corrupted JSON, invalid mastery values, and reports telemetry on errors', () => {
  const events: TelemetryEvent[] = [];
  const unregister = registerTelemetrySink((evt) => events.push(evt));

  try {
    assert.deepEqual(
      sanitizeMasteryRecord({ q1: 'mastered', q2: 'invalid', q3: 'assisted', '': 'missed' }),
      { q1: 'mastered', q3: 'assisted' },
    );

    const corruptStorage = createMemoryStorage({
      quadratic_city_mastery_classic_v1: '{not valid json',
      quadratic_city_unlocked_sector_v1: '99',
      quadratic_city_best_score_v1: '-500',
    });

    assert.deepEqual(readStoredMastery('classic', corruptStorage), {});
    assert.equal(readStoredUnlockedSector(corruptStorage), 1);
    assert.equal(readStoredBestScore('classic', corruptStorage), 0);
    assert.ok(
      events.some((e) => e.category === 'storage' && e.level === 'warn'),
      'Expected storage telemetry warning on corrupted JSON',
    );

    const mem = createMemoryStorage();
    assert.equal(writeStoredMastery('nsc-2025-p1', { 'p1-q1': 'mastered' }, mem), true);
    assert.deepEqual(readStoredMastery('nsc-2025-p1', mem), { 'p1-q1': 'mastered' });
    assert.equal(writeStoredBestScore('nsc-2025-p1', 1250.9, mem), true);
    assert.equal(readStoredBestScore('nsc-2025-p1', mem), 1250);

    // Per-profile scoped storage isolation (v2 schema)
    assert.equal(writeStoredMastery('nsc-2025-p1', { 'p1-q1': 'mastered' }, mem, 'profile-a'), true);
    assert.equal(writeStoredMastery('nsc-2025-p1', { 'p1-q1': 'missed' }, mem, 'profile-b'), true);
    assert.deepEqual(readStoredMastery('nsc-2025-p1', mem, 'profile-a'), { 'p1-q1': 'mastered' });
    assert.deepEqual(readStoredMastery('nsc-2025-p1', mem, 'profile-b'), { 'p1-q1': 'missed' });
    assert.equal(writeStoredBestScore('classic', 2200, mem, 'profile-a'), true);
    assert.equal(readStoredBestScore('classic', mem, 'profile-b'), 0);
  } finally {
    unregister();
  }
});

test('gameState is pure and emits typed domain events for shots, ticks, and timeouts', () => {
  const stateA = createInitialGameState({ autostart: true });
  const stateB = createInitialGameState({ autostart: true });

  const answerSlot = stateA.puzzle.options.findIndex((o) => o.isAnswer);
  const outA = fireAtSlot(stateA, answerSlot);
  const outB = fireAtSlot(stateB, answerSlot);

  // Pure determinism: identical inputs produce identical feedbackSeq
  assert.equal(outA.state.feedbackSeq, outB.state.feedbackSeq);
  assert.equal(outA.events[0]?.type, 'shot_fired');
  assert.equal(outA.events[1]?.type, 'puzzle_solved');

  // Surge tick & timeout events in Sector 3
  let s3 = createInitialGameState({ autostart: true, highestUnlockedSector: 3 });
  s3 = startGameRun(s3, 3);
  s3 = { ...s3, timeRemainingSec: 5.05 };
  const tickRes = tickTimer(s3, 0.1);
  assert.equal(tickRes.timedOut, false);
  assert.equal(tickRes.events.some((e) => e.type === 'surge_tick'), true);

  const timeoutRes = tickTimer({ ...s3, timeRemainingSec: 0.05 }, 0.1);
  assert.equal(timeoutRes.timedOut, true);
  assert.equal(timeoutRes.events.some((e) => e.type === 'timeout'), true);
});
