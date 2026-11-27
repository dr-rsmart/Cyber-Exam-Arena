import crypto from 'node:crypto';
import {
  CAMPAIGN_ORDER,
  getAllSectorTemplates,
  getCampaignTotalMarks,
  SECTOR_ORDER,
} from '../src/game/mathEngine.ts';
import { POINTS_PER_MARK } from '../src/game/gameState.ts';
import { AVATAR_OPTIONS, normalizeHandle } from '../src/game/profile.ts';
import type {
  AvatarId,
  CampaignId,
  LeaderboardBoard,
  MasteryRecord,
  PlayerProfile,
  QuestionMastery,
  SectorId,
} from '../src/game/types.ts';
import type { RecordRunPayload } from './repository.ts';
import { TEMP_RESET_PASSWORD } from './auth.ts';

export class ValidationError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string>;

  constructor(
    message: string,
    options?: { statusCode?: number; code?: string; details?: Record<string, string> },
  ) {
    super(message);
    this.name = 'ValidationError';
    this.statusCode = options?.statusCode ?? 400;
    this.code = options?.code ?? 'VALIDATION_ERROR';
    this.details = options?.details;
  }
}

const VALID_CAMPAIGNS = new Set<CampaignId>(CAMPAIGN_ORDER);
const VALID_AVATARS = new Set<AvatarId>(AVATAR_OPTIONS.map((a) => a.id));
const VALID_BOARDS = new Set<LeaderboardBoard>(['exam_mark', 'fastest_fingers']);
const VALID_MASTERY = new Set<QuestionMastery>(['mastered', 'assisted', 'missed']);

const CAMPAIGN_MAX_PUZZLES: Record<CampaignId, number> = {
  classic: SECTOR_ORDER.reduce((sum, sid) => sum + getAllSectorTemplates('classic')[sid].length, 0),
  'nsc-2025-p1': SECTOR_ORDER.reduce(
    (sum, sid) => sum + getAllSectorTemplates('nsc-2025-p1')[sid].length,
    0,
  ),
  'nsc-2025-p2': SECTOR_ORDER.reduce(
    (sum, sid) => sum + getAllSectorTemplates('nsc-2025-p2')[sid].length,
    0,
  ),
};

const VALID_PUZZLE_IDS: Record<CampaignId, Set<string>> = {
  classic: new Set(
    SECTOR_ORDER.flatMap((sid) => getAllSectorTemplates('classic')[sid].map((p) => p.id)),
  ),
  'nsc-2025-p1': new Set(
    SECTOR_ORDER.flatMap((sid) => getAllSectorTemplates('nsc-2025-p1')[sid].map((p) => p.id)),
  ),
  'nsc-2025-p2': new Set(
    SECTOR_ORDER.flatMap((sid) => getAllSectorTemplates('nsc-2025-p2')[sid].map((p) => p.id)),
  ),
};

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return raw as Record<string, unknown>;
}

function requireFiniteInt(
  obj: Record<string, unknown>,
  field: string,
  min: number,
  max: number,
  statusCode = 400,
): number {
  const val = obj[field];
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ValidationError(`Field "${field}" must be a finite number`, {
      statusCode,
      details: { [field]: 'Expected a finite number' },
    });
  }
  const rounded = Math.round(val);
  if (rounded < min || rounded > max) {
    throw new ValidationError(`Field "${field}" out of bounds (${min}..${max})`, {
      statusCode,
      code: statusCode === 422 ? 'SCORE_INTEGRITY_VIOLATION' : 'VALIDATION_ERROR',
      details: { [field]: `Must be between ${min} and ${max}` },
    });
  }
  return rounded;
}

export function validateProfileId(raw: string): string {
  const cleaned = stripControlChars(raw);
  if (cleaned.length < 3 || cleaned.length > 80 || !/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
    throw new ValidationError('Invalid profile ID format', {
      details: { profileId: 'Must be 3..80 safe ASCII identifier characters' },
    });
  }
  return cleaned;
}

export function validateCampaignId(raw: unknown): CampaignId {
  if (typeof raw !== 'string' || !VALID_CAMPAIGNS.has(raw as CampaignId)) {
    throw new ValidationError('Invalid campaignId', {
      details: { campaignId: `Must be one of: ${CAMPAIGN_ORDER.join(', ')}` },
    });
  }
  return raw as CampaignId;
}

export function validateLeaderboardQuery(url: URL): {
  board: LeaderboardBoard;
  campaign: CampaignId | 'all';
  limit: number;
  offset: number;
} {
  const rawBoard = url.searchParams.get('board') ?? 'exam_mark';
  if (!VALID_BOARDS.has(rawBoard as LeaderboardBoard)) {
    throw new ValidationError('Invalid leaderboard board parameter', {
      details: { board: 'Must be "exam_mark" or "fastest_fingers"' },
    });
  }

  const rawCampaign = url.searchParams.get('campaign') ?? 'all';
  if (rawCampaign !== 'all' && !VALID_CAMPAIGNS.has(rawCampaign as CampaignId)) {
    throw new ValidationError('Invalid campaign filter', {
      details: { campaign: `Must be "all" or one of: ${CAMPAIGN_ORDER.join(', ')}` },
    });
  }

  const rawLimit = Number.parseInt(url.searchParams.get('limit') ?? '50', 10);
  const rawOffset = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 50;
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(10000, rawOffset)) : 0;

  return {
    board: rawBoard as LeaderboardBoard,
    campaign: rawCampaign as CampaignId | 'all',
    limit,
    offset,
  };
}

export function validateProfilePayload(raw: unknown, explicitId?: string): PlayerProfile {
  const body = asObject(raw);
  const rawName = typeof body.displayName === 'string' ? stripControlChars(body.displayName) : '';
  if (rawName.length < 2 || rawName.length > 28) {
    throw new ValidationError('Display name must be between 2 and 28 characters', {
      details: { displayName: 'Expected 2..28 characters' },
    });
  }

  const idSource = explicitId ?? (typeof body.id === 'string' && body.id.trim().length > 0 ? body.id : undefined);
  const id = idSource ? validateProfileId(idSource) : `player-${crypto.randomUUID()}`;

  const rawHandle = typeof body.handle === 'string' ? stripControlChars(body.handle) : undefined;
  const handle = normalizeHandle(rawHandle, rawName);

  const rawSchool = typeof body.school === 'string' ? stripControlChars(body.school) : '';
  const school = (rawSchool || 'Sovereign Academy').slice(0, 36);

  const rawGrade = typeof body.grade === 'string' ? stripControlChars(body.grade) : '';
  const grade = (rawGrade || 'Grade 12 · NSC').slice(0, 24);

  const avatarId: AvatarId =
    typeof body.avatarId === 'string' && VALID_AVATARS.has(body.avatarId as AvatarId)
      ? (body.avatarId as AvatarId)
      : 'gold-crest';

  const createdAt =
    typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
      ? body.createdAt
      : new Date().toISOString();

  return {
    id,
    displayName: rawName,
    handle,
    school,
    grade,
    avatarId,
    createdAt,
  };
}

export function validateProgressPayload(
  raw: unknown,
  campaignId: CampaignId,
): { bestScore: number; highestUnlockedSector: SectorId } {
  const body = asObject(raw);
  const maxPossiblePoints = getCampaignTotalMarks(campaignId) * POINTS_PER_MARK;
  const bestScore = requireFiniteInt(body, 'bestScore', 0, maxPossiblePoints, 422);
  const sectorRaw = requireFiniteInt(body, 'highestUnlockedSector', 1, 4, 400);
  return {
    bestScore,
    highestUnlockedSector: sectorRaw as SectorId,
  };
}

export function validateMasteryPayload(raw: unknown, campaignId: CampaignId): MasteryRecord {
  const body = asObject(raw);
  const source =
    body.mastery && typeof body.mastery === 'object' && !Array.isArray(body.mastery)
      ? (body.mastery as Record<string, unknown>)
      : body;

  const validIds = VALID_PUZZLE_IDS[campaignId];
  const entries = Object.entries(source);
  if (entries.length > 200) {
    throw new ValidationError('Mastery payload exceeds maximum entry count');
  }

  const sanitized: MasteryRecord = {};
  for (const [puzzleId, status] of entries) {
    if (!validIds.has(puzzleId)) {
      throw new ValidationError(`Unknown puzzleId "${puzzleId}" for campaign "${campaignId}"`, {
        statusCode: 422,
        code: 'UNKNOWN_PUZZLE_ID',
      });
    }
    if (typeof status !== 'string' || !VALID_MASTERY.has(status as QuestionMastery)) {
      throw new ValidationError(`Invalid mastery status for "${puzzleId}"`, {
        details: { [puzzleId]: 'Must be mastered, assisted, or missed' },
      });
    }
    sanitized[puzzleId] = status as QuestionMastery;
  }

  return sanitized;
}

/**
 * Validates and enforces domain anti-tamper invariants on submitted game runs.
 * Rejects impossible scores, mark totals, or speed points with HTTP 422.
 */
export function validateRunSubmission(
  raw: unknown,
  options?: { expectedProfileId?: string; idempotencyKey?: string },
): RecordRunPayload {
  const body = asObject(raw);
  const profileId = options?.expectedProfileId
    ? validateProfileId(options.expectedProfileId)
    : validateProfileId(typeof body.profileId === 'string' ? body.profileId : '');
  const campaignId = validateCampaignId(body.campaignId);

  const rawClientRunId =
    options?.idempotencyKey ??
    (typeof body.clientRunId === 'string' ? body.clientRunId : undefined);
  const clientRunId = rawClientRunId
    ? stripControlChars(rawClientRunId).slice(0, 80) || undefined
    : undefined;

  const expectedMarksTotal = getCampaignTotalMarks(campaignId);
  const maxSpeedPoints = expectedMarksTotal * POINTS_PER_MARK;
  const maxPuzzles = CAMPAIGN_MAX_PUZZLES[campaignId];

  const examMarksEarned = requireFiniteInt(body, 'examMarksEarned', 0, expectedMarksTotal, 422);
  const speedPoints = requireFiniteInt(body, 'speedPoints', 0, maxSpeedPoints, 422);
  const avgSpeedPct = requireFiniteInt(body, 'avgSpeedPct', 0, 100, 422);
  const equationsSolved = requireFiniteInt(body, 'equationsSolved', 0, maxPuzzles, 422);
  const accuracy = requireFiniteInt(body, 'accuracy', 0, 100, 422);
  const elapsedSec = requireFiniteInt(body, 'elapsedSec', 0, 86400, 422);
  const hintsUsed = requireFiniteInt(body, 'hintsUsed', 0, 500, 422);

  // Anti-tamper cross-field consistency checks:
  // Speed points cannot exceed (earned marks * 100) because each question awards at most marks * 100 pts.
  const maxEarnedSpeedPoints = examMarksEarned * POINTS_PER_MARK;
  if (speedPoints > maxEarnedSpeedPoints) {
    throw new ValidationError(
      `Speed points (${speedPoints}) exceed maximum achievable for ${examMarksEarned} earned marks (${maxEarnedSpeedPoints})`,
      {
        statusCode: 422,
        code: 'SCORE_INTEGRITY_VIOLATION',
      },
    );
  }

  // Canonical server-side percentage calculation prevents spoofed percentages.
  const examMarkPct = Math.min(100, Math.round((examMarksEarned / expectedMarksTotal) * 100));

  return {
    profileId,
    campaignId,
    examMarksEarned,
    examMarksTotal: expectedMarksTotal,
    examMarkPct,
    speedPoints,
    maxSpeedPoints,
    avgSpeedPct,
    equationsSolved,
    accuracy,
    elapsedSec,
    hintsUsed,
    ...(clientRunId ? { clientRunId } : {}),
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(raw: unknown): string {
  const cleaned = typeof raw === 'string' ? stripControlChars(raw).toLowerCase() : '';
  if (cleaned.length < 5 || cleaned.length > 120 || !EMAIL_REGEX.test(cleaned)) {
    throw new ValidationError('Please provide a valid email address', {
      details: { email: 'Valid email address required' },
    });
  }
  return cleaned;
}

export function validatePassword(raw: unknown, fieldName = 'password'): string {
  if (typeof raw !== 'string') {
    throw new ValidationError(`Field "${fieldName}" is required`, {
      details: { [fieldName]: 'Password is required' },
    });
  }
  if (raw.length < 6 || raw.length > 128) {
    throw new ValidationError('Password must be between 6 and 128 characters', {
      details: { [fieldName]: 'Must be 6..128 characters' },
    });
  }
  return raw;
}

export function validateRegisterPayload(raw: unknown): {
  profile: PlayerProfile;
  email: string;
  password: string;
} {
  const body = asObject(raw);
  const email = validateEmail(body.email);
  const password = validatePassword(body.password, 'password');
  const profile = validateProfilePayload(body);
  return {
    profile: { ...profile, email },
    email,
    password,
  };
}

export function validateLoginPayload(raw: unknown): { email: string; password: string } {
  const body = asObject(raw);
  const email = validateEmail(body.email);
  const password = validatePassword(body.password, 'password');
  return { email, password };
}

export function validateForgotPasswordPayload(raw: unknown): { email: string } {
  const body = asObject(raw);
  return { email: validateEmail(body.email) };
}

export function validateChangePasswordPayload(raw: unknown): {
  email?: string;
  currentPassword?: string;
  resetToken?: string;
  newPassword: string;
} {
  const body = asObject(raw);
  const email =
    typeof body.email === 'string' && body.email.trim().length > 0
      ? validateEmail(body.email)
      : undefined;
  const resetToken =
    typeof body.resetToken === 'string' && body.resetToken.trim().length >= 16
      ? stripControlChars(body.resetToken)
      : undefined;
  const currentPassword =
    typeof body.currentPassword === 'string' && body.currentPassword.length > 0
      ? validatePassword(body.currentPassword, 'currentPassword')
      : undefined;
  if (!resetToken && !currentPassword) {
    throw new ValidationError('Either currentPassword or resetToken is required', {
      details: { currentPassword: 'Current password or reset token is required' },
    });
  }
  const newPassword = validatePassword(body.newPassword, 'newPassword');
  if (newPassword === TEMP_RESET_PASSWORD) {
    throw new ValidationError('Please choose a new password different from the temporary password', {
      details: { newPassword: `New password cannot be ${TEMP_RESET_PASSWORD}` },
    });
  }
  return { email, currentPassword, resetToken, newPassword };
}
