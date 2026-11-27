import type { RecordedRunRankings, RankedLeaderboardRow } from './leaderboard';
import { reportTelemetry } from './telemetry';
import type {
  CampaignId,
  LeaderboardBoard,
  MasteryRecord,
  PlayerProfile,
  RunStatsSnapshot,
  SectorId,
} from './types';

const API_BASE = '/api/v1';
const REQUEST_TIMEOUT_MS = 4000;
const OUTBOX_STORAGE_KEY = 'cyber-exam-arena-sync-outbox-v1';
const MAX_OUTBOX_ITEMS = 50;

type OutboxItem =
  | {
      kind: 'progress';
      profileId: string;
      campaignId: CampaignId;
      bestScore: number;
      highestUnlockedSector: SectorId;
    }
  | {
      kind: 'mastery';
      profileId: string;
      campaignId: CampaignId;
      mastery: MasteryRecord;
    }
  | {
      kind: 'run';
      profileId: string;
      clientRunId: string;
      campaignId: CampaignId;
      examMarksEarned: number;
      speedPoints: number;
      avgSpeedPct: number;
      equationsSolved: number;
      accuracy: number;
      elapsedSec: number;
      hintsUsed: number;
    };

function readOutbox(): OutboxItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OutboxItem[]) : [];
  } catch {
    return [];
  }
}

function writeOutbox(items: OutboxItem[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (items.length === 0) {
      window.localStorage.removeItem(OUTBOX_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items.slice(-MAX_OUTBOX_ITEMS)));
  } catch {
    // Ignore storage quota errors
  }
}

function enqueueOutbox(item: OutboxItem): void {
  const existing = readOutbox();
  if (item.kind === 'progress') {
    const idx = existing.findIndex(
      (e) => e.kind === 'progress' && e.profileId === item.profileId && e.campaignId === item.campaignId,
    );
    if (idx >= 0) {
      const prev = existing[idx] as Extract<OutboxItem, { kind: 'progress' }>;
      existing[idx] = {
        ...item,
        bestScore: Math.max(prev.bestScore, item.bestScore),
        highestUnlockedSector: Math.max(prev.highestUnlockedSector, item.highestUnlockedSector) as SectorId,
      };
      writeOutbox(existing);
      return;
    }
  } else if (item.kind === 'mastery') {
    const idx = existing.findIndex(
      (e) => e.kind === 'mastery' && e.profileId === item.profileId && e.campaignId === item.campaignId,
    );
    if (idx >= 0) {
      const prev = existing[idx] as Extract<OutboxItem, { kind: 'mastery' }>;
      existing[idx] = {
        ...item,
        mastery: { ...prev.mastery, ...item.mastery },
      };
      writeOutbox(existing);
      return;
    }
  } else if (item.kind === 'run') {
    if (existing.some((e) => e.kind === 'run' && e.clientRunId === item.clientRunId)) {
      return;
    }
  }
  existing.push(item);
  writeOutbox(existing);
}

function generateClientRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `crun-${crypto.randomUUID()}`;
  }
  return `crun-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        credentials: 'same-origin',
        ...init,
        signal: controller.signal,
        headers: {
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init?.headers ?? {}),
        },
      });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    reportTelemetry('session', 'info', 'Backend API unavailable; using offline local storage', {
      path,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
  status?: number;
  offline?: boolean;
}

async function fetchApiResult<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  if (typeof fetch !== 'function') {
    return { ok: false, offline: true, error: 'Fetch unavailable' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        credentials: 'same-origin',
        ...init,
        signal: controller.signal,
        headers: {
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init?.headers ?? {}),
        },
      });
      const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        const errObj = json?.error as { message?: string; code?: string } | undefined;
        return {
          ok: false,
          status: res.status,
          code: errObj?.code,
          error: errObj?.message ?? `Request failed (${res.status})`,
        };
      }
      return { ok: true, status: res.status, data: json as T };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    reportTelemetry('session', 'info', 'Auth API unreachable; offline fallback available', {
      path,
      error: err instanceof Error ? err.message : String(err),
    });
    return { ok: false, offline: true, error: 'Unable to reach server' };
  }
}

export interface AuthSessionResponse {
  authenticated: boolean;
  profile: PlayerProfile | null;
  mustChangePassword: boolean;
}

export interface AuthProfileResponse {
  profile: PlayerProfile;
  mustChangePassword: boolean;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  email: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
  message: string;
}

export async function getCurrentAuthSession(): Promise<ApiResult<AuthSessionResponse>> {
  return fetchApiResult<AuthSessionResponse>('/auth/me');
}

export async function registerWithEmail(payload: {
  displayName: string;
  email: string;
  password: string;
  handle?: string;
  school?: string;
  grade?: string;
  avatarId?: PlayerProfile['avatarId'];
}): Promise<ApiResult<AuthProfileResponse>> {
  return fetchApiResult<AuthProfileResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<ApiResult<AuthProfileResponse>> {
  return fetchApiResult<AuthProfileResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutSession(): Promise<ApiResult<{ ok: boolean }>> {
  return fetchApiResult<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
  });
}

export async function requestPasswordReset(
  email: string,
): Promise<ApiResult<ForgotPasswordResponse>> {
  return fetchApiResult<ForgotPasswordResponse>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function changeAccountPassword(payload: {
  email?: string;
  currentPassword: string;
  newPassword: string;
}): Promise<ApiResult<AuthProfileResponse>> {
  return fetchApiResult<AuthProfileResponse>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchProfilesFromApi(): Promise<PlayerProfile[] | null> {
  const data = await fetchJson<{ profiles: PlayerProfile[] }>('/profiles?limit=50&offset=0');
  return data?.profiles ?? null;
}

export async function syncProfileToApi(profile: PlayerProfile): Promise<PlayerProfile | null> {
  const data = await fetchJson<{ profile: PlayerProfile }>(
    `/profiles/${encodeURIComponent(profile.id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(profile),
    },
  );
  return data?.profile ?? null;
}

export interface RemoteProgressSummary {
  campaignId: CampaignId;
  bestScore: number;
  highestUnlockedSector: SectorId;
  mastery: MasteryRecord;
}

export interface RemoteProfileStatePayload {
  profile: PlayerProfile;
  progress: Record<CampaignId, RemoteProgressSummary>;
}

export async function fetchProfileProgressFromApi(
  profileId: string,
): Promise<RemoteProfileStatePayload | null> {
  return fetchJson<RemoteProfileStatePayload>(
    `/profiles/${encodeURIComponent(profileId)}/progress`,
  );
}

export async function syncProgressToApi(
  profileId: string,
  campaignId: CampaignId,
  bestScore: number,
  highestUnlockedSector: SectorId,
): Promise<boolean> {
  const res = await fetchApiResult<{ progress: unknown }>(
    `/profiles/${encodeURIComponent(profileId)}/progress/${encodeURIComponent(campaignId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ bestScore, highestUnlockedSector }),
    },
  );
  if (res.ok) return true;
  if (res.offline || (res.status !== undefined && res.status >= 500)) {
    enqueueOutbox({ kind: 'progress', profileId, campaignId, bestScore, highestUnlockedSector });
  }
  return false;
}

export async function syncMasteryToApi(
  profileId: string,
  campaignId: CampaignId,
  mastery: MasteryRecord,
): Promise<boolean> {
  if (Object.keys(mastery).length === 0) return true;
  const res = await fetchApiResult<{ mastery: MasteryRecord }>(
    `/profiles/${encodeURIComponent(profileId)}/mastery/${encodeURIComponent(campaignId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ mastery }),
    },
  );
  if (res.ok) return true;
  if (res.offline || (res.status !== undefined && res.status >= 500)) {
    enqueueOutbox({ kind: 'mastery', profileId, campaignId, mastery });
  }
  return false;
}

export async function submitRunToApi(
  profile: PlayerProfile,
  snapshot: RunStatsSnapshot,
  clientRunId = generateClientRunId(),
): Promise<RecordedRunRankings | null> {
  const payload = {
    profileId: profile.id,
    clientRunId,
    campaignId: snapshot.campaignId,
    examMarksEarned: snapshot.examMarksEarned,
    speedPoints: snapshot.score,
    avgSpeedPct: snapshot.avgSpeedPct,
    equationsSolved: snapshot.equationsSolved,
    accuracy: snapshot.accuracy,
    elapsedSec: snapshot.elapsedSec,
    hintsUsed: snapshot.hintsUsed,
  };

  const res = await fetchApiResult<RecordedRunRankings>('/runs', {
    method: 'POST',
    headers: { 'Idempotency-Key': clientRunId },
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data) return res.data;
  if (res.offline || (res.status !== undefined && res.status >= 500)) {
    enqueueOutbox({ kind: 'run', ...payload });
  }
  return null;
}

export async function flushOfflineSyncOutbox(activeProfileId: string): Promise<number> {
  const queue = readOutbox();
  if (queue.length === 0) return 0;

  const remaining: OutboxItem[] = [];
  let flushed = 0;

  for (const item of queue) {
    if (item.profileId !== activeProfileId) {
      remaining.push(item);
      continue;
    }

    let res: ApiResult<unknown>;
    if (item.kind === 'progress') {
      res = await fetchApiResult(
        `/profiles/${encodeURIComponent(item.profileId)}/progress/${encodeURIComponent(item.campaignId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            bestScore: item.bestScore,
            highestUnlockedSector: item.highestUnlockedSector,
          }),
        },
      );
    } else if (item.kind === 'mastery') {
      res = await fetchApiResult(
        `/profiles/${encodeURIComponent(item.profileId)}/mastery/${encodeURIComponent(item.campaignId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({ mastery: item.mastery }),
        },
      );
    } else {
      res = await fetchApiResult('/runs', {
        method: 'POST',
        headers: { 'Idempotency-Key': item.clientRunId },
        body: JSON.stringify({
          profileId: item.profileId,
          clientRunId: item.clientRunId,
          campaignId: item.campaignId,
          examMarksEarned: item.examMarksEarned,
          speedPoints: item.speedPoints,
          avgSpeedPct: item.avgSpeedPct,
          equationsSolved: item.equationsSolved,
          accuracy: item.accuracy,
          elapsedSec: item.elapsedSec,
          hintsUsed: item.hintsUsed,
        }),
      });
    }

    if (res.ok) {
      flushed += 1;
    } else if (res.offline || (res.status !== undefined && res.status >= 500)) {
      remaining.push(item);
    }
    // Drop non-retriable 4xx items cleanly so bad payloads do not poison the outbox
  }

  writeOutbox(remaining);
  return flushed;
}

export interface RemoteLeaderboardPayload {
  rows: RankedLeaderboardRow[];
  total: number;
}

export async function fetchLeaderboardFromApi(
  board: LeaderboardBoard,
  campaignFilter: CampaignId | 'all',
  limit = 50,
  offset = 0,
): Promise<RemoteLeaderboardPayload | null> {
  const params = new URLSearchParams({
    board,
    campaign: campaignFilter,
    limit: String(limit),
    offset: String(offset),
  });
  return fetchJson<RemoteLeaderboardPayload>(`/leaderboards?${params.toString()}`);
}
