import { getLastSectorId, getNextSectorId, isLastSector } from './campaignRegistry';
import {
  buildPuzzle,
  getCampaignConfig,
  getCampaignTotalMarks,
  getSectorConfig,
} from './mathEngine';
import type {
  CampaignId,
  GameEvent,
  GameState,
  MathPuzzle,
  NodeStatus,
  QuestionMastery,
  RunStatsSnapshot,
  SectorId,
  ShotOutcome,
  TickOutcome,
} from './types';

export const MAX_INTEGRITY = 5;
export const SECONDS_PER_MARK = 60;
export const POINTS_PER_MARK = 100;
export const HELP_TIME_PENALTY_RATIO = 0.1;

export function getQuestionMarks(puzzle: Pick<MathPuzzle, 'marks'>): number {
  return typeof puzzle.marks === 'number' && puzzle.marks > 0 ? puzzle.marks : 1;
}

export function getQuestionTimeLimitSec(
  puzzle: Pick<MathPuzzle, 'marks'>,
  timerEnabled: boolean,
): number | null {
  if (!timerEnabled) return null;
  return getQuestionMarks(puzzle) * SECONDS_PER_MARK;
}

export function getHelpTimePenaltySec(timeLimitSec: number | null): number {
  if (timeLimitSec === null || timeLimitSec <= 0) return 0;
  return timeLimitSec * HELP_TIME_PENALTY_RATIO;
}

export function calculateQuestionSpeedPoints(
  marks: number,
  secondsLeft: number | null,
  totalSeconds: number | null,
): { points: number; timePct: number; maxPoints: number } {
  const safeMarks = Math.max(1, marks);
  const maxPoints = safeMarks * POINTS_PER_MARK;
  if (secondsLeft === null || totalSeconds === null || totalSeconds <= 0) {
    return { points: Math.round(maxPoints * 0.5), timePct: 0, maxPoints };
  }
  const clampedLeft = Math.max(0, Math.min(totalSeconds, secondsLeft));
  const ratio = clampedLeft / totalSeconds;
  return {
    points: Math.round(ratio * maxPoints),
    timePct: Math.round(ratio * 100),
    maxPoints,
  };
}

function formatPenaltySec(sec: number): string {
  const rounded = Math.round(sec * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}s` : `${rounded.toFixed(1)}s`;
}

function computeSolvedMastery(state: GameState): QuestionMastery {
  const hadWrong = state.nodeStatuses.includes('wrong');
  return state.hintOpen || state.hintUsedOnPuzzle || hadWrong ? 'assisted' : 'mastered';
}

function createSnapshot(state: GameState): RunStatsSnapshot {
  const campaign = getCampaignConfig(state.campaignId);
  const sector = getSectorConfig(state.sectorId, state.campaignId);
  const accuracy =
    state.totalAttempts > 0 ? Math.round((state.correctHits / state.totalAttempts) * 100) : 100;
  const examMarksTotal = Math.max(1, state.totalCampaignMarks);
  const examMarkPct = Math.min(100, Math.round((state.marksEarned / examMarksTotal) * 100));
  const avgSpeedPct =
    state.timedQuestionsSolved > 0
      ? Math.round(state.speedPctSum / state.timedQuestionsSolved)
      : 0;
  return {
    campaignId: state.campaignId,
    campaignName: campaign.name,
    score: state.score,
    bestScore: Math.max(state.bestScore, state.score),
    sectorReached: state.sectorId,
    sectorName: sector.name,
    equationsSolved: state.equationsSolved,
    totalAttempts: state.totalAttempts,
    correctHits: state.correctHits,
    accuracy,
    maxCombo: state.maxCombo,
    integrityRemaining: state.integrity,
    maxIntegrity: state.maxIntegrity,
    elapsedSec: Math.round(state.elapsedSec),
    bossHpRemaining: sector.isBoss ? Math.max(0, state.bossHp) : 100,
    hintsUsed: state.hintsUsed,
    examMarksEarned: state.marksEarned,
    examMarksTotal,
    examMarkPct,
    maxSpeedPoints: examMarksTotal * POINTS_PER_MARK,
    avgSpeedPct,
  };
}

export function createInitialGameState(options?: {
  campaignId?: CampaignId;
  startSector?: SectorId;
  bestScore?: number;
  highestUnlockedSector?: SectorId;
  timerEnabled?: boolean;
  autostart?: boolean;
}): GameState {
  const campaignId: CampaignId = options?.campaignId ?? 'classic';
  const campaign = getCampaignConfig(campaignId);
  const timerEnabled = options?.timerEnabled ?? true;
  const sectorId: SectorId = options?.startSector ?? 1;
  const bestScore = options?.bestScore ?? 0;
  const highestUnlockedSector: SectorId = campaign.unlockAllSectors
    ? getLastSectorId(campaignId)
    : (options?.highestUnlockedSector ?? 1);
  const puzzle = buildPuzzle(sectorId, 0, 0, campaignId);
  const effectiveTimeLimit = getQuestionTimeLimitSec(puzzle, timerEnabled);

  return {
    campaignId,
    timerEnabled,
    phase: options?.autostart ? 'playing' : 'title',
    sectorId,
    highestUnlockedSector,
    puzzleIndexInSector: 0,
    puzzle,
    nodeStatuses: puzzle.options.map(() => 'idle'),
    lockedValues: [],
    score: 0,
    bestScore,
    combo: 0,
    maxCombo: 0,
    integrity: MAX_INTEGRITY,
    maxIntegrity: MAX_INTEGRITY,
    equationsSolved: 0,
    marksEarned: 0,
    totalCampaignMarks: getCampaignTotalMarks(campaignId),
    speedPctSum: 0,
    timedQuestionsSolved: 0,
    solvedPuzzleIds: [],
    correctHits: 0,
    totalAttempts: 0,
    timeRemainingSec: effectiveTimeLimit,
    timeLimitSec: effectiveTimeLimit,
    bossHp: 100,
    hintOpen: false,
    hintUsedOnPuzzle: false,
    hintStepIndex: 1,
    hintsUsed: 0,
    elapsedSec: 0,
    feedbackSeq: 1,
    feedback: null,
    endSnapshot: null,
  };
}

export function startGameRun(
  prev: GameState,
  targetSector?: SectorId,
  options?: {
    campaignId?: CampaignId;
    timerEnabled?: boolean;
    bestScore?: number;
    highestUnlockedSector?: SectorId;
  },
): GameState {
  const campaignId: CampaignId = options?.campaignId ?? prev.campaignId;
  const campaign = getCampaignConfig(campaignId);
  const timerEnabled = options?.timerEnabled ?? prev.timerEnabled;
  const highestUnlockedSector: SectorId = campaign.unlockAllSectors
    ? getLastSectorId(campaignId)
    : (options?.highestUnlockedSector ?? prev.highestUnlockedSector);
  const bestScore = options?.bestScore ?? prev.bestScore;
  const requested = targetSector ?? 1;
  const sectorId: SectorId = campaign.unlockAllSectors
    ? requested
    : requested <= highestUnlockedSector
      ? requested
      : highestUnlockedSector;
  const puzzle = buildPuzzle(sectorId, 0, Math.floor(prev.elapsedSec), campaignId);
  const effectiveTimeLimit = getQuestionTimeLimitSec(puzzle, timerEnabled);

  return {
    ...prev,
    campaignId,
    timerEnabled,
    bestScore,
    highestUnlockedSector,
    phase: 'playing',
    sectorId,
    puzzleIndexInSector: 0,
    puzzle,
    nodeStatuses: puzzle.options.map(() => 'idle'),
    lockedValues: [],
    score: 0,
    combo: 0,
    maxCombo: 0,
    integrity: MAX_INTEGRITY,
    equationsSolved: 0,
    marksEarned: 0,
    totalCampaignMarks: getCampaignTotalMarks(campaignId),
    speedPctSum: 0,
    timedQuestionsSolved: 0,
    solvedPuzzleIds: [],
    correctHits: 0,
    totalAttempts: 0,
    timeRemainingSec: effectiveTimeLimit,
    timeLimitSec: effectiveTimeLimit,
    bossHp: 100,
    hintOpen: false,
    hintUsedOnPuzzle: false,
    hintStepIndex: 1,
    hintsUsed: 0,
    elapsedSec: 0,
    feedback: null,
    endSnapshot: null,
  };
}

export function fireAtSlot(state: GameState, slotIndex: number): ShotOutcome {
  if (state.phase !== 'playing') {
    return { state, result: 'ignored', slotIndex, scoreDelta: 0, events: [] };
  }
  const option = state.puzzle.options[slotIndex];
  if (!option) {
    return { state, result: 'ignored', slotIndex, scoreDelta: 0, events: [] };
  }
  if (state.nodeStatuses[slotIndex] !== 'idle') {
    return { state, result: 'ignored', slotIndex, scoreDelta: 0, events: [] };
  }

  const nextSeq = state.feedbackSeq + 1;
  const nextStatuses: NodeStatus[] = [...state.nodeStatuses];
  const totalAttempts = state.totalAttempts + 1;
  const events: GameEvent[] = [{ type: 'shot_fired', slotIndex }];

  if (option.isAnswer) {
    nextStatuses[slotIndex] = 'locked';
    const nextLocked = [...state.lockedValues, option.value];
    const nextCombo = state.combo + 1;
    const nextMaxCombo = Math.max(state.maxCombo, nextCombo);
    const correctHits = state.correctHits + 1;

    // Check if all required answers (e.g., 2 roots in Sector 2) are locked
    const allLocked = state.puzzle.answers.every((ans) => nextLocked.includes(ans));

    if (!allLocked) {
      const remaining = state.puzzle.answers.length - nextLocked.length;
      events.push({ type: 'root_locked', slotIndex, combo: nextCombo });
      return {
        state: {
          ...state,
          nodeStatuses: nextStatuses,
          lockedValues: nextLocked,
          combo: nextCombo,
          maxCombo: nextMaxCombo,
          correctHits,
          totalAttempts,
          feedbackSeq: nextSeq,
          feedback: {
            id: nextSeq,
            kind: 'root_lock',
            message: `Root ${option.label} Locked`,
            detail: `${remaining} harmonic root remaining`,
          },
        },
        result: 'root_locked',
        slotIndex,
        scoreDelta: 0,
        events,
      };
    }

    // Equation completely solved! Calculate Fastest-Fingers speed points:
    // [(secondsLeft / totalSeconds) * (marks * 100)]
    const questionMarks = getQuestionMarks(state.puzzle);
    const alreadySolved = state.solvedPuzzleIds.includes(state.puzzle.id);
    const speedCalc = calculateQuestionSpeedPoints(
      questionMarks,
      state.timeRemainingSec,
      state.timeLimitSec,
    );
    const scoreDelta = alreadySolved ? 0 : speedCalc.points;
    const nextScore = state.score + scoreDelta;
    const nextBest = Math.max(state.bestScore, nextScore);
    const nextMarksEarned = alreadySolved ? state.marksEarned : state.marksEarned + questionMarks;
    const nextSolvedPuzzleIds = alreadySolved
      ? state.solvedPuzzleIds
      : [...state.solvedPuzzleIds, state.puzzle.id];
    const isTimedSolve = !alreadySolved && state.timerEnabled && state.timeLimitSec !== null;
    const nextSpeedPctSum = isTimedSolve ? state.speedPctSum + speedCalc.timePct : state.speedPctSum;
    const nextTimedQuestionsSolved = isTimedSolve
      ? state.timedQuestionsSolved + 1
      : state.timedQuestionsSolved;

    const campaign = getCampaignConfig(state.campaignId);
    const sectorConfig = getSectorConfig(state.sectorId, state.campaignId);
    const nextEquationsSolved = state.equationsSolved + 1;
    const nextPuzzleIndex = state.puzzleIndexInSector + 1;
    const nextBossHp = sectorConfig.isBoss
      ? Math.max(
          0,
          Math.round(((sectorConfig.puzzleCount - nextPuzzleIndex) / sectorConfig.puzzleCount) * 100),
        )
      : state.bossHp;
    const solvedMastery = computeSolvedMastery(state);

    // Sector cleared?
    if (nextPuzzleIndex >= sectorConfig.puzzleCount) {
      if (isLastSector(state.campaignId, state.sectorId)) {
        const victoryState: GameState = {
          ...state,
          phase: 'victory',
          nodeStatuses: nextStatuses,
          lockedValues: nextLocked,
          score: nextScore,
          bestScore: nextBest,
          combo: nextCombo,
          maxCombo: nextMaxCombo,
          equationsSolved: nextEquationsSolved,
          marksEarned: nextMarksEarned,
          speedPctSum: nextSpeedPctSum,
          timedQuestionsSolved: nextTimedQuestionsSolved,
          solvedPuzzleIds: nextSolvedPuzzleIds,
          correctHits,
          totalAttempts,
          bossHp: 0,
          hintOpen: false,
          feedbackSeq: nextSeq,
          feedback: {
            id: nextSeq,
            kind: 'clear',
            message:
              state.campaignId === 'classic'
                ? 'Citadel Boss Core Neutralized'
                : `${campaign.shortName} Complete`,
            detail:
              state.campaignId === 'classic'
                ? 'The Quadratic City is synchronized'
                : `${sectorConfig.name} cleared · +${scoreDelta} pts`,
          },
        };
        victoryState.endSnapshot = createSnapshot(victoryState);
        events.push({
          type: 'victory',
          slotIndex,
          puzzleId: state.puzzle.id,
          mastery: solvedMastery,
        });
        return {
          state: victoryState,
          result: 'victory',
          slotIndex,
          scoreDelta,
          events,
        };
      }

      const nextSector = getNextSectorId(state.campaignId, state.sectorId);
      const highestUnlocked: SectorId = campaign.unlockAllSectors
        ? getLastSectorId(state.campaignId)
        : nextSector > state.highestUnlockedSector
          ? nextSector
          : state.highestUnlockedSector;

      events.push({
        type: 'sector_cleared',
        slotIndex,
        puzzleId: state.puzzle.id,
        mastery: solvedMastery,
      });

      return {
        state: {
          ...state,
          phase: 'sector_clear',
          highestUnlockedSector: highestUnlocked,
          nodeStatuses: nextStatuses,
          lockedValues: nextLocked,
          score: nextScore,
          bestScore: nextBest,
          combo: nextCombo,
          maxCombo: nextMaxCombo,
          equationsSolved: nextEquationsSolved,
          marksEarned: nextMarksEarned,
          speedPctSum: nextSpeedPctSum,
          timedQuestionsSolved: nextTimedQuestionsSolved,
          solvedPuzzleIds: nextSolvedPuzzleIds,
          correctHits,
          totalAttempts,
          hintOpen: false,
          feedbackSeq: nextSeq,
          feedback: {
            id: nextSeq,
            kind: 'clear',
            message: `${sectorConfig.name} Cleared`,
            detail: `+${scoreDelta} pts · Proceeding to ${getSectorConfig(nextSector, state.campaignId).name}`,
          },
        },
        result: 'sector_cleared',
        slotIndex,
        scoreDelta,
        events,
      };
    }

    // Advance to next equation in current sector
    const nextPuzzle = buildPuzzle(
      state.sectorId,
      nextPuzzleIndex,
      nextEquationsSolved,
      state.campaignId,
    );
    const nextTimeLimit = getQuestionTimeLimitSec(nextPuzzle, state.timerEnabled);
    events.push({
      type: 'puzzle_solved',
      slotIndex,
      combo: nextCombo,
      puzzleId: state.puzzle.id,
      mastery: solvedMastery,
    });
    const speedDetail = state.timerEnabled
      ? `+${scoreDelta}/${speedCalc.maxPoints} pts (${speedCalc.timePct}% speed)`
      : `+${scoreDelta} pts (practice)`;
    return {
      state: {
        ...state,
        puzzleIndexInSector: nextPuzzleIndex,
        puzzle: nextPuzzle,
        nodeStatuses: nextPuzzle.options.map(() => 'idle'),
        lockedValues: [],
        score: nextScore,
        bestScore: nextBest,
        combo: nextCombo,
        maxCombo: nextMaxCombo,
        equationsSolved: nextEquationsSolved,
        marksEarned: nextMarksEarned,
        speedPctSum: nextSpeedPctSum,
        timedQuestionsSolved: nextTimedQuestionsSolved,
        solvedPuzzleIds: nextSolvedPuzzleIds,
        correctHits,
        totalAttempts,
        timeRemainingSec: nextTimeLimit,
        timeLimitSec: nextTimeLimit,
        bossHp: nextBossHp,
        hintOpen: false,
        hintUsedOnPuzzle: false,
        hintStepIndex: 1,
        feedbackSeq: nextSeq,
        feedback: {
          id: nextSeq,
          kind: 'hit',
          message: sectorConfig.isBoss
            ? `Boss Core Hit · ${nextBossHp}% Integrity Left`
            : `Node ${option.label} Synchronized`,
          detail: speedDetail,
        },
      },
      result: 'puzzle_solved',
      slotIndex,
      scoreDelta,
      events,
    };
  }

  // Wrong answer hit
  nextStatuses[slotIndex] = 'wrong';
  const nextIntegrity = Math.max(0, state.integrity - 1);

  if (nextIntegrity <= 0) {
    const defeatState: GameState = {
      ...state,
      phase: 'gameover',
      nodeStatuses: nextStatuses,
      combo: 0,
      integrity: 0,
      totalAttempts,
      hintOpen: false,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'wrong',
        message: 'Shield Integrity Depleted',
        detail: `Node ${option.label} caused harmonic overload`,
      },
    };
    defeatState.endSnapshot = createSnapshot(defeatState);
    events.push({
      type: 'wrong_hit',
      slotIndex,
      puzzleId: state.puzzle.id,
      isGameOver: true,
    });
    return { state: defeatState, result: 'gameover', slotIndex, scoreDelta: 0, events };
  }

  events.push({
    type: 'wrong_hit',
    slotIndex,
    puzzleId: state.puzzle.id,
    isGameOver: false,
  });
  return {
    state: {
      ...state,
      nodeStatuses: nextStatuses,
      combo: 0,
      integrity: nextIntegrity,
      totalAttempts,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'wrong',
        message: `Dissonance on ${option.label}`,
        detail: `Shield integrity ${nextIntegrity}/${state.maxIntegrity}`,
      },
    },
    result: 'wrong_hit',
    slotIndex,
    scoreDelta: 0,
    events,
  };
}

export function proceedToNextSector(state: GameState): GameState {
  if (state.phase !== 'sector_clear') return state;
  const campaign = getCampaignConfig(state.campaignId);
  const nextSector = getNextSectorId(state.campaignId, state.sectorId);
  const config = getSectorConfig(nextSector, state.campaignId);
  const puzzle = buildPuzzle(nextSector, 0, state.equationsSolved + nextSector, state.campaignId);
  const effectiveTimeLimit = getQuestionTimeLimitSec(puzzle, state.timerEnabled);
  return {
    ...state,
    phase: 'playing',
    sectorId: nextSector,
    puzzleIndexInSector: 0,
    puzzle,
    nodeStatuses: puzzle.options.map(() => 'idle'),
    lockedValues: [],
    integrity: campaign.restoreIntegrityBetweenSectors ? MAX_INTEGRITY : state.integrity,
    timeRemainingSec: effectiveTimeLimit,
    timeLimitSec: effectiveTimeLimit,
    bossHp: config.isBoss ? 100 : state.bossHp,
    hintOpen: false,
    hintUsedOnPuzzle: false,
    hintStepIndex: 1,
    feedback: null,
  };
}

export function tickTimer(state: GameState, dtSec: number): TickOutcome {
  if (state.phase !== 'playing' || dtSec <= 0) {
    return { state, timedOut: false, events: [] };
  }

  const nextElapsed = state.elapsedSec + dtSec;
  if (!state.timerEnabled || state.timeRemainingSec === null) {
    return { state: { ...state, elapsedSec: nextElapsed }, timedOut: false, events: [] };
  }

  const nextRemaining = state.timeRemainingSec - dtSec;
  if (nextRemaining > 0) {
    const prevCeil = Math.ceil(state.timeRemainingSec);
    const nextCeil = Math.ceil(nextRemaining);
    const events: GameEvent[] = [];
    if (nextRemaining <= 6 && nextCeil !== prevCeil) {
      events.push({ type: 'surge_tick', secondsLeft: nextCeil });
    }
    return {
      state: {
        ...state,
        elapsedSec: nextElapsed,
        timeRemainingSec: nextRemaining,
      },
      timedOut: false,
      events,
    };
  }

  // Question timer expired!
  const nextSeq = state.feedbackSeq + 1;
  const nextIntegrity = Math.max(0, state.integrity - 1);
  if (nextIntegrity <= 0) {
    const defeatState: GameState = {
      ...state,
      phase: 'gameover',
      elapsedSec: nextElapsed,
      timeRemainingSec: 0,
      combo: 0,
      integrity: 0,
      hintOpen: false,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'timeout',
        message: 'Question Timer Expired',
        detail: 'Shield integrity depleted',
      },
    };
    defeatState.endSnapshot = createSnapshot(defeatState);
    return {
      state: defeatState,
      timedOut: true,
      events: [{ type: 'timeout', isGameOver: true }],
    };
  }

  const effectiveTimeLimit = getQuestionTimeLimitSec(state.puzzle, state.timerEnabled);
  return {
    state: {
      ...state,
      elapsedSec: nextElapsed,
      timeRemainingSec: effectiveTimeLimit,
      combo: 0,
      integrity: nextIntegrity,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'timeout',
        message: 'Time Expired · Shield Hit',
        detail: `Timer reset · Shield ${nextIntegrity}/${state.maxIntegrity}`,
      },
    },
    timedOut: true,
    events: [{ type: 'timeout', isGameOver: false }],
  };
}

function applyHelpTimePenalty(state: GameState, targetStepIndex: number): GameState {
  const nextHintsUsed = state.hintsUsed + 1;
  const nextSeq = state.feedbackSeq + 1;
  const totalSteps = state.puzzle.hintSteps.length;

  if (!state.timerEnabled || state.timeLimitSec === null || state.timeRemainingSec === null) {
    return {
      ...state,
      hintOpen: true,
      hintUsedOnPuzzle: true,
      hintStepIndex: targetStepIndex,
      hintsUsed: nextHintsUsed,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'hint_penalty',
        message: 'Memo Unlocked',
        detail: `Step ${targetStepIndex}/${totalSteps} · Untimed practice`,
      },
    };
  }

  const penaltySec = getHelpTimePenaltySec(state.timeLimitSec);
  const nextRemaining = state.timeRemainingSec - penaltySec;

  if (nextRemaining <= 0) {
    const nextIntegrity = Math.max(0, state.integrity - 1);
    if (nextIntegrity <= 0) {
      const defeatState: GameState = {
        ...state,
        phase: 'gameover',
        timeRemainingSec: 0,
        combo: 0,
        integrity: 0,
        hintOpen: false,
        hintUsedOnPuzzle: true,
        hintStepIndex: targetStepIndex,
        hintsUsed: nextHintsUsed,
        feedbackSeq: nextSeq,
        feedback: {
          id: nextSeq,
          kind: 'timeout',
          message: 'Help Overdrew Clock (−10%)',
          detail: 'Shield integrity depleted',
        },
      };
      defeatState.endSnapshot = createSnapshot(defeatState);
      return defeatState;
    }

    return {
      ...state,
      hintOpen: true,
      hintUsedOnPuzzle: true,
      hintStepIndex: targetStepIndex,
      hintsUsed: nextHintsUsed,
      timeRemainingSec: state.timeLimitSec,
      combo: 0,
      integrity: nextIntegrity,
      feedbackSeq: nextSeq,
      feedback: {
        id: nextSeq,
        kind: 'timeout',
        message: `Help −${formatPenaltySec(penaltySec)} Drained Clock`,
        detail: `Timer reset · Shield ${nextIntegrity}/${state.maxIntegrity}`,
      },
    };
  }

  return {
    ...state,
    hintOpen: true,
    hintUsedOnPuzzle: true,
    hintStepIndex: targetStepIndex,
    hintsUsed: nextHintsUsed,
    timeRemainingSec: nextRemaining,
    feedbackSeq: nextSeq,
    feedback: {
      id: nextSeq,
      kind: 'hint_penalty',
      message: `Help Used · −${formatPenaltySec(penaltySec)} (−10% Time)`,
      detail: `Step ${targetStepIndex} of ${totalSteps} revealed`,
    },
  };
}

export function toggleHintProtocol(state: GameState): GameState {
  if (state.phase !== 'playing') return state;
  if (state.hintOpen) {
    return { ...state, hintOpen: false };
  }
  return applyHelpTimePenalty(state, state.hintStepIndex);
}

export function revealNextHintStep(state: GameState): GameState {
  if (state.phase !== 'playing') return state;
  const maxSteps = state.puzzle.hintSteps.length;
  if (state.hintStepIndex >= maxSteps) {
    return state.hintOpen ? state : applyHelpTimePenalty(state, state.hintStepIndex);
  }
  return applyHelpTimePenalty(state, state.hintStepIndex + 1);
}

export function setPaused(state: GameState, paused: boolean): GameState {
  if (paused && state.phase === 'playing') {
    return { ...state, phase: 'paused' };
  }
  if (!paused && state.phase === 'paused') {
    return { ...state, phase: 'playing' };
  }
  return state;
}

export function jumpToPuzzle(
  state: GameState,
  targetSector: SectorId,
  puzzleIndex: number,
): GameState {
  const campaign = getCampaignConfig(state.campaignId);
  if (!campaign.unlockAllSectors && targetSector > state.highestUnlockedSector) {
    return state;
  }
  const sectorConfig = getSectorConfig(targetSector, state.campaignId);
  const clampedIdx = Math.max(0, Math.min(sectorConfig.puzzleCount - 1, puzzleIndex));
  const puzzle = buildPuzzle(targetSector, clampedIdx, clampedIdx + targetSector, state.campaignId);
  const effectiveTimeLimit = getQuestionTimeLimitSec(puzzle, state.timerEnabled);
  const bossHp =
    targetSector === 4
      ? Math.max(
          0,
          Math.round(((sectorConfig.puzzleCount - clampedIdx) / sectorConfig.puzzleCount) * 100),
        )
      : 100;

  return {
    ...state,
    phase: 'playing',
    sectorId: targetSector,
    puzzleIndexInSector: clampedIdx,
    puzzle,
    nodeStatuses: puzzle.options.map(() => 'idle'),
    lockedValues: [],
    timeRemainingSec: effectiveTimeLimit,
    timeLimitSec: effectiveTimeLimit,
    bossHp,
    hintOpen: false,
    hintUsedOnPuzzle: false,
    hintStepIndex: 1,
    feedback: null,
    endSnapshot: null,
  };
}

export function returnToTitle(state: GameState): GameState {
  const puzzle = buildPuzzle(1, 0, 0, state.campaignId);
  const effectiveTimeLimit = getQuestionTimeLimitSec(puzzle, state.timerEnabled);
  return {
    ...state,
    phase: 'title',
    sectorId: 1,
    puzzleIndexInSector: 0,
    puzzle,
    nodeStatuses: puzzle.options.map(() => 'idle'),
    lockedValues: [],
    timeRemainingSec: effectiveTimeLimit,
    timeLimitSec: effectiveTimeLimit,
    hintOpen: false,
    hintUsedOnPuzzle: false,
    hintStepIndex: 1,
    feedback: null,
    endSnapshot: null,
  };
}
