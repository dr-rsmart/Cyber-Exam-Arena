import { reportTelemetry } from './telemetry';
import type { CampaignId, MasteryRecord, QuestionMastery, SectorId } from './types';

export const SAVE_SCHEMA_VERSION = 2;
export const STORAGE_BEST_KEY = 'quadratic_city_best_score_v1';
export const STORAGE_UNLOCK_KEY = 'quadratic_city_unlocked_sector_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const VALID_MASTERY_VALUES = new Set<QuestionMastery>(['mastered', 'assisted', 'missed']);

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sanitizeProfileScope(profileId: string | null | undefined): string | null {
  if (!profileId) return null;
  const trimmed = profileId.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return trimmed.length > 0 ? trimmed.slice(0, 64) : null;
}

export function bestScoreStorageKey(campaignId: CampaignId, profileId?: string | null): string {
  const scope = sanitizeProfileScope(profileId);
  if (scope) {
    return `quadratic_city_v${SAVE_SCHEMA_VERSION}_${scope}_best_${campaignId}`;
  }
  return campaignId === 'classic'
    ? STORAGE_BEST_KEY
    : `quadratic_city_best_score_${campaignId}_v1`;
}

export function masteryStorageKey(campaignId: CampaignId, profileId?: string | null): string {
  const scope = sanitizeProfileScope(profileId);
  if (scope) {
    return `quadratic_city_v${SAVE_SCHEMA_VERSION}_${scope}_mastery_${campaignId}`;
  }
  return `quadratic_city_mastery_${campaignId}_v1`;
}

export function unlockedSectorStorageKey(profileId?: string | null): string {
  const scope = sanitizeProfileScope(profileId);
  if (scope) {
    return `quadratic_city_v${SAVE_SCHEMA_VERSION}_${scope}_unlocked_sector`;
  }
  return STORAGE_UNLOCK_KEY;
}

export function sanitizeMasteryRecord(raw: unknown): MasteryRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: MasteryRecord = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key === 'string' && key.length > 0 && VALID_MASTERY_VALUES.has(value as QuestionMastery)) {
      result[key] = value as QuestionMastery;
    }
  }
  return result;
}

export function readStoredMastery(
  campaignId: CampaignId,
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): MasteryRecord {
  if (!storage) return {};
  try {
    const scopedKey = masteryStorageKey(campaignId, profileId);
    const raw = storage.getItem(scopedKey);
    if (!raw) return {};
    return sanitizeMasteryRecord(JSON.parse(raw));
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to read mastery record; falling back to empty', {
      campaignId,
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return {};
  }
}

export function writeStoredMastery(
  campaignId: CampaignId,
  mastery: MasteryRecord,
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      masteryStorageKey(campaignId, profileId),
      JSON.stringify(sanitizeMasteryRecord(mastery)),
    );
    return true;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to persist mastery record', {
      campaignId,
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function readStoredBestScore(
  campaignId: CampaignId,
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): number {
  if (!storage) return 0;
  try {
    const raw = storage.getItem(bestScoreStorageKey(campaignId, profileId));
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to read best score', {
      campaignId,
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return 0;
  }
}

export function writeStoredBestScore(
  campaignId: CampaignId,
  bestScore: number,
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): boolean {
  if (!storage) return false;
  const safeScore = Number.isFinite(bestScore) && bestScore > 0 ? Math.floor(bestScore) : 0;
  try {
    storage.setItem(bestScoreStorageKey(campaignId, profileId), String(safeScore));
    return true;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to persist best score', {
      campaignId,
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function readStoredUnlockedSector(
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): SectorId {
  if (!storage) return 1;
  try {
    const raw = storage.getItem(unlockedSectorStorageKey(profileId));
    const parsed = raw ? Number.parseInt(raw, 10) : 1;
    if (parsed === 1 || parsed === 2 || parsed === 3 || parsed === 4) {
      return parsed;
    }
    return 1;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to read unlocked sector', {
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return 1;
  }
}

export function writeStoredUnlockedSector(
  sectorId: SectorId,
  storage: StorageLike | null = getDefaultStorage(),
  profileId?: string | null,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(unlockedSectorStorageKey(profileId), String(sectorId));
    return true;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to persist unlocked sector', {
      sectorId,
      profileId: profileId ?? 'legacy',
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
