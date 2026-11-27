export type GamePhase = 'title' | 'playing' | 'paused' | 'sector_clear' | 'victory' | 'gameover';

export type EntryStage = 'welcome' | 'profile' | 'menu';

export type AvatarId =
  | 'gold-crest'
  | 'turquoise-prism'
  | 'cobalt-shield'
  | 'terracotta-nova'
  | 'emerald-matrix'
  | 'violet-pulse';

export type PlayerRole = 'scholar' | 'admin';

export interface PlayerProfile {
  id: string;
  displayName: string;
  handle: string;
  email?: string;
  role?: PlayerRole;
  school: string;
  grade: string;
  avatarId: AvatarId;
  createdAt: string;
  mustChangePassword?: boolean;
}

export type LeaderboardBoard = 'exam_mark' | 'fastest_fingers';

export interface LeaderboardEntry {
  id: string;
  playerId: string;
  playerName: string;
  playerHandle: string;
  school: string;
  avatarId: AvatarId;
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
  recordedAt: string;
  isSeeded?: boolean;
}

export type CampaignId = 'classic' | 'nsc-2025-p1' | 'nsc-2025-p2';

export type SectorId = 1 | 2 | 3 | 4;

export type NodeStatus = 'idle' | 'locked' | 'wrong';

export type QuestionMastery = 'mastered' | 'assisted' | 'missed';
export type MasteryRecord = Record<string, QuestionMastery>;

export type ExamDiagramId =
  | 'p1-q4-hyperbola'
  | 'p1-q5-parabola-exp'
  | 'p1-q6-functions'
  | 'p1-q9-cubic'
  | 'p1-q10-optimization'
  | 'p1-q11-venn'
  | 'p2-q1-stats'
  | 'p2-q2-regression'
  | 'p2-q3-analytical-triangle'
  | 'p2-q4-analytical-circle'
  | 'p2-q5-cartesian-trig'
  | 'p2-q6-trig-graphs'
  | 'p2-q7-3d-trig'
  | 'p2-q8-circle-thm'
  | 'p2-q8-circle-thm-2'
  | 'p2-q9-proportion'
  | 'p2-q10-circle-proof'
  | 'p2-q11-circle-thm-1'
  | 'p2-q11-circle-thm-2';

export type AnswerValue = string | number;

export interface SectorConfig {
  id: SectorId;
  code: string;
  name: string;
  subtitle: string;
  focus: string;
  puzzleCount: number;
  timeLimitSec: number | null; // null = untimed
  accentHex: string;
  accentColor: number;
  secondaryColor: number;
  isBoss: boolean;
}

export interface CampaignConfig {
  id: CampaignId;
  code: string;
  name: string;
  shortName: string;
  subject: string;
  arenaWorld: string;
  subtitle: string;
  badge: string;
  leaderboardEligible: boolean;
  unlockAllSectors: boolean;
  restoreIntegrityBetweenSectors: boolean;
  sectors: Record<SectorId, SectorConfig>;
}

export interface PuzzleTemplate {
  id: string;
  sectorId: SectorId;
  categoryLabel: string;
  promptLabel: string;
  equationDisplay: string;
  secondaryLine?: string;
  examRef?: string;
  marks?: number;
  contextNote?: string;
  diagramId?: ExamDiagramId;
  answers: AnswerValue[];
  distractors: AnswerValue[];
  hintSteps: string[];
}

export interface MathOption {
  id: string;
  slotIndex: number; // 0..5 corresponding to keys 1..6
  label: string;
  value: AnswerValue;
  isAnswer: boolean;
}

export interface MathPuzzle {
  id: string;
  sectorId: SectorId;
  categoryLabel: string;
  promptLabel: string;
  equationDisplay: string;
  secondaryLine?: string;
  examRef?: string;
  marks?: number;
  contextNote?: string;
  diagramId?: ExamDiagramId;
  answers: AnswerValue[]; // 1 value for linear/exp/boss, 2 distinct values for quadratic/dual-root
  options: MathOption[];
  hintSteps: string[];
}

export interface RunStatsSnapshot {
  campaignId: CampaignId;
  campaignName: string;
  score: number;
  bestScore: number;
  sectorReached: SectorId;
  sectorName: string;
  equationsSolved: number;
  totalAttempts: number;
  correctHits: number;
  accuracy: number;
  maxCombo: number;
  integrityRemaining: number;
  maxIntegrity: number;
  elapsedSec: number;
  bossHpRemaining: number;
  hintsUsed: number;
  examMarksEarned: number;
  examMarksTotal: number;
  examMarkPct: number;
  maxSpeedPoints: number;
  avgSpeedPct: number;
}

export interface FeedbackBanner {
  id: number;
  kind: 'hit' | 'root_lock' | 'clear' | 'wrong' | 'timeout' | 'hint_penalty';
  message: string;
  detail?: string;
}

export interface GameState {
  campaignId: CampaignId;
  timerEnabled: boolean;
  phase: GamePhase;
  sectorId: SectorId;
  highestUnlockedSector: SectorId;
  puzzleIndexInSector: number;
  puzzle: MathPuzzle;
  nodeStatuses: NodeStatus[];
  lockedValues: AnswerValue[];
  score: number;
  bestScore: number;
  combo: number;
  maxCombo: number;
  integrity: number;
  maxIntegrity: number;
  equationsSolved: number;
  marksEarned: number;
  totalCampaignMarks: number;
  speedPctSum: number;
  timedQuestionsSolved: number;
  solvedPuzzleIds: string[];
  correctHits: number;
  totalAttempts: number;
  timeRemainingSec: number | null;
  timeLimitSec: number | null;
  bossHp: number; // 0..100 in Sector 4
  hintOpen: boolean;
  hintUsedOnPuzzle: boolean;
  hintStepIndex: number; // how many hint steps currently revealed (1..hintSteps.length)
  hintsUsed: number;
  elapsedSec: number;
  feedbackSeq: number;
  feedback: FeedbackBanner | null;
  endSnapshot: RunStatsSnapshot | null;
}

export type GameEvent =
  | { type: 'shot_fired'; slotIndex: number }
  | { type: 'root_locked'; slotIndex: number; combo: number }
  | { type: 'puzzle_solved'; slotIndex: number; combo: number; puzzleId: string; mastery: QuestionMastery }
  | { type: 'sector_cleared'; slotIndex: number; puzzleId: string; mastery: QuestionMastery }
  | { type: 'victory'; slotIndex: number; puzzleId: string; mastery: QuestionMastery }
  | { type: 'wrong_hit'; slotIndex: number; puzzleId: string; isGameOver: boolean }
  | { type: 'timeout'; isGameOver: boolean }
  | { type: 'surge_tick'; secondsLeft: number };

export interface ShotOutcome {
  state: GameState;
  result: 'ignored' | 'root_locked' | 'puzzle_solved' | 'sector_cleared' | 'victory' | 'wrong_hit' | 'gameover';
  slotIndex: number;
  scoreDelta: number;
  events: GameEvent[];
}

export interface TickOutcome {
  state: GameState;
  timedOut: boolean;
  events: GameEvent[];
}
