import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQuestionSpeedPoints,
  createInitialGameState,
  fireAtSlot,
  getQuestionMarks,
  jumpToPuzzle,
  MAX_INTEGRITY,
  proceedToNextSector,
  revealNextHintStep,
  SECONDS_PER_MARK,
  startGameRun,
  tickTimer,
  toggleHintProtocol,
} from './gameState';

test('initial state boots into title unless autostart is true', () => {
  const titleState = createInitialGameState();
  assert.equal(titleState.phase, 'title');
  assert.equal(titleState.integrity, MAX_INTEGRITY);

  const autoState = createInitialGameState({ autostart: true });
  assert.equal(autoState.phase, 'playing');
});

test('Sector 1 progression clears sector after 3 solved linear equations and unlocks Sector 2', () => {
  let state = createInitialGameState({ autostart: true });

  for (let i = 0; i < 3; i++) {
    const answerSlot = state.puzzle.options.findIndex((o) => o.isAnswer);
    assert.ok(answerSlot >= 0);
    const outcome = fireAtSlot(state, answerSlot);
    state = outcome.state;
    if (i < 2) {
      assert.equal(outcome.result, 'puzzle_solved');
      assert.equal(state.phase, 'playing');
    } else {
      assert.equal(outcome.result, 'sector_cleared');
      assert.equal(state.phase, 'sector_clear');
      assert.equal(state.highestUnlockedSector, 2);
    }
  }

  state = proceedToNextSector(state);
  assert.equal(state.phase, 'playing');
  assert.equal(state.sectorId, 2);
});

test('Sector 2 quadratic gate requires locking BOTH roots before advancing', () => {
  let state = createInitialGameState({ autostart: true, highestUnlockedSector: 2 });
  state = startGameRun(state, 2);
  assert.equal(state.sectorId, 2);
  assert.equal(state.puzzle.answers.length, 2);

  const rootSlots = state.puzzle.options
    .map((o, idx) => (o.isAnswer ? idx : -1))
    .filter((idx) => idx >= 0);
  assert.equal(rootSlots.length, 2);

  // Lock first root
  const firstOutcome = fireAtSlot(state, rootSlots[0]);
  assert.equal(firstOutcome.result, 'root_locked');
  assert.equal(firstOutcome.state.lockedValues.length, 1);
  assert.equal(firstOutcome.state.nodeStatuses[rootSlots[0]], 'locked');
  assert.equal(firstOutcome.state.puzzleIndexInSector, 0);

  // Shooting the same locked root again is ignored
  const repeatOutcome = fireAtSlot(firstOutcome.state, rootSlots[0]);
  assert.equal(repeatOutcome.result, 'ignored');

  // Lock second root -> advances puzzle
  const secondOutcome = fireAtSlot(firstOutcome.state, rootSlots[1]);
  assert.equal(secondOutcome.result, 'puzzle_solved');
  assert.equal(secondOutcome.state.puzzleIndexInSector, 1);
});

test('wrong shots drain integrity and trigger gameover at 0 integrity with frozen snapshot', () => {
  let state = createInitialGameState({ autostart: true });
  let wrongHits = 0;

  while (state.phase === 'playing') {
    const wrongSlot = state.puzzle.options.findIndex(
      (o, idx) => !o.isAnswer && state.nodeStatuses[idx] === 'idle',
    );
    assert.ok(wrongSlot >= 0);
    const outcome = fireAtSlot(state, wrongSlot);
    state = outcome.state;
    wrongHits += 1;
  }

  assert.equal(wrongHits, MAX_INTEGRITY);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.integrity, 0);
  assert.ok(state.endSnapshot !== null);
  assert.equal(state.endSnapshot?.integrityRemaining, 0);
});

test('Sector 3 surge timer deals integrity damage on timeout', () => {
  let state = createInitialGameState({ autostart: true, highestUnlockedSector: 3 });
  state = startGameRun(state, 3);
  assert.ok(state.timeRemainingSec !== null);

  const ticked = tickTimer(state, (state.timeRemainingSec ?? 28) + 1);
  assert.equal(ticked.timedOut, true);
  assert.equal(ticked.state.integrity, MAX_INTEGRITY - 1);
});

test('Sector 4 Boss Core reduces HP per solved equation and reaches victory at 0% HP', () => {
  let state = createInitialGameState({ autostart: true, highestUnlockedSector: 4 });
  state = startGameRun(state, 4);
  assert.equal(state.bossHp, 100);

  for (let i = 0; i < 4; i++) {
    const answerSlot = state.puzzle.options.findIndex((o) => o.isAnswer);
    const outcome = fireAtSlot(state, answerSlot);
    state = outcome.state;
    if (i < 3) {
      assert.equal(outcome.result, 'puzzle_solved');
      assert.ok(state.bossHp < 100);
    } else {
      assert.equal(outcome.result, 'victory');
      assert.equal(state.phase, 'victory');
      assert.equal(state.bossHp, 0);
      assert.ok(state.endSnapshot !== null);
    }
  }
});

test('Hint protocol toggles open and steps sequentially through breakdown', () => {
  let state = createInitialGameState({ autostart: true });
  assert.equal(state.hintOpen, false);

  state = toggleHintProtocol(state);
  assert.equal(state.hintOpen, true);
  assert.equal(state.hintStepIndex, 1);

  state = revealNextHintStep(state);
  assert.equal(state.hintStepIndex, 2);
});

test('Exam campaigns support untimed practice mode, sector jumping, shield restore, and full completion', () => {
  for (const campaignId of ['nsc-2025-p1', 'nsc-2025-p2'] as const) {
    let state = createInitialGameState({
      campaignId,
      timerEnabled: false,
      autostart: true,
    });
    assert.equal(state.campaignId, campaignId);
    assert.equal(state.highestUnlockedSector, 4);

    // Take 1 wrong hit in Sector 1 to verify shield restore on proceedToNextSector
    const wrongIdx = state.puzzle.options.findIndex((o) => !o.isAnswer);
    state = fireAtSlot(state, wrongIdx).state;
    assert.equal(state.integrity, MAX_INTEGRITY - 1);

    // Solve every task across all 4 sectors to victory
    while (state.phase !== 'victory') {
      assert.notEqual(state.phase, 'gameover');
      if (state.phase === 'sector_clear') {
        state = proceedToNextSector(state);
        assert.equal(state.integrity, MAX_INTEGRITY, 'Exam campaigns restore integrity per sector');
        assert.equal(state.timeRemainingSec, null, 'Untimed practice mode disables surge timer');
        continue;
      }

      const nextAnsIdx = state.puzzle.options.findIndex(
        (o, idx) => o.isAnswer && state.nodeStatuses[idx] === 'idle',
      );
      assert.ok(nextAnsIdx >= 0, `Expected an unlocked answer slot on ${state.puzzle.id}`);
      state = fireAtSlot(state, nextAnsIdx).state;
    }

    assert.equal(state.phase, 'victory');
    assert.equal(state.bossHp, 0);
    assert.equal(state.endSnapshot?.campaignId, campaignId);
    assert.equal(state.equationsSolved, campaignId === 'nsc-2025-p1' ? 49 : 54);
  }
});

test('jumpToPuzzle navigates directly to exam questions while respecting Classic sector locks', () => {
  // NSC Paper 1 allows jumping directly to any sector and question index
  const p1 = createInitialGameState({ campaignId: 'nsc-2025-p1', autostart: true });
  const jumped = jumpToPuzzle(p1, 4, 8);
  assert.equal(jumped.sectorId, 4);
  assert.equal(jumped.puzzleIndexInSector, 8);
  assert.equal(jumped.phase, 'playing');
  assert.ok(jumped.bossHp > 0 && jumped.bossHp < 100);

  // Classic mode refuses jump into a locked sector
  const classic = createInitialGameState({ campaignId: 'classic', autostart: true });
  const blocked = jumpToPuzzle(classic, 3, 0);
  assert.equal(blocked.sectorId, 1);
  assert.equal(blocked.puzzleIndexInSector, 0);
});

test('per-question timer uses 1 minute per mark and Fastest-Fingers formula scales points by % time left', () => {
  // User example: 40s left on a 60s (1-mark) question => (40/60) * (1 * 100) = 67 pts
  const oneMarkCalc = calculateQuestionSpeedPoints(1, 40, 60);
  assert.equal(oneMarkCalc.points, 67);
  assert.equal(oneMarkCalc.timePct, 67);
  assert.equal(oneMarkCalc.maxPoints, 100);

  // 4-mark question (240s) with 180s left => (180/240) * (4 * 100) = 300 pts
  const fourMarkCalc = calculateQuestionSpeedPoints(4, 180, 240);
  assert.equal(fourMarkCalc.points, 300);
  assert.equal(fourMarkCalc.timePct, 75);
  assert.equal(fourMarkCalc.maxPoints, 400);

  // Live state check on NSC Paper 1 Q1 (2 marks => 120s timer)
  let state = createInitialGameState({ campaignId: 'nsc-2025-p1', autostart: true });
  const qMarks = getQuestionMarks(state.puzzle);
  assert.equal(state.timeLimitSec, qMarks * SECONDS_PER_MARK);
  assert.equal(state.timeRemainingSec, qMarks * SECONDS_PER_MARK);

  // Tick 30 seconds off a 120s (2-mark) question => 90s left => (90/120) * 200 = 150 pts
  state = tickTimer(state, 30).state;
  let totalDelta = 0;
  const answerSlots = state.puzzle.options
    .map((o, idx) => (o.isAnswer ? idx : -1))
    .filter((idx) => idx >= 0);
  for (const slotIdx of answerSlots) {
    const outcome = fireAtSlot(state, slotIdx);
    totalDelta += outcome.scoreDelta;
    state = outcome.state;
  }
  assert.equal(totalDelta, Math.round((90 / (qMarks * 60)) * (qMarks * 100)));
  assert.equal(state.marksEarned, qMarks);
});

test('Help button deducts 10% of question time on every open and every revealed step, but not on close', () => {
  // Classic Sector 1 Q1 is 1 mark => 60s timer => 10% penalty = 6s per open/step
  let state = createInitialGameState({ campaignId: 'classic', autostart: true });
  assert.equal(state.timeLimitSec, 60);
  assert.equal(state.timeRemainingSec, 60);

  // Open help => -6s (54s left), step 1 revealed
  state = toggleHintProtocol(state);
  assert.equal(state.hintOpen, true);
  assert.equal(state.hintStepIndex, 1);
  assert.equal(state.timeRemainingSec, 54);
  assert.equal(state.hintsUsed, 1);

  // Reveal next step => -6s (48s left), step 2 revealed
  state = revealNextHintStep(state);
  assert.equal(state.hintStepIndex, 2);
  assert.equal(state.timeRemainingSec, 48);
  assert.equal(state.hintsUsed, 2);

  // Close help => no penalty (48s left)
  state = toggleHintProtocol(state);
  assert.equal(state.hintOpen, false);
  assert.equal(state.timeRemainingSec, 48);

  // Re-open help => another -6s (42s left)
  state = toggleHintProtocol(state);
  assert.equal(state.hintOpen, true);
  assert.equal(state.timeRemainingSec, 42);
  assert.equal(state.hintsUsed, 3);

  // Using help when remaining time <= 10% drains clock & damages shield
  const lowClockState = { ...state, hintOpen: false, timeRemainingSec: 4 };
  const overdrawn = toggleHintProtocol(lowClockState);
  assert.equal(overdrawn.integrity, MAX_INTEGRITY - 1);
  assert.equal(overdrawn.timeRemainingSec, 60);
});

test('sticky hint tracking records assisted mastery even when help drawer is closed before answering', () => {
  let state = createInitialGameState({ campaignId: 'classic', autostart: true });
  // Open help then close it prior to answering
  state = toggleHintProtocol(state);
  assert.equal(state.hintUsedOnPuzzle, true);
  state = toggleHintProtocol(state);
  assert.equal(state.hintOpen, false);
  assert.equal(state.hintUsedOnPuzzle, true);

  const ansIdx = state.puzzle.options.findIndex((o) => o.isAnswer);
  const outcome = fireAtSlot(state, ansIdx);
  const solvedEvt = outcome.events.find((e) => e.type === 'puzzle_solved');
  assert.ok(solvedEvt && solvedEvt.type === 'puzzle_solved');
  assert.equal(solvedEvt.mastery, 'assisted');
  // Next puzzle resets sticky hint flag
  assert.equal(outcome.state.hintUsedOnPuzzle, false);
});
