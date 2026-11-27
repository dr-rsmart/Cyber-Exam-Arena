import type { StorageLike } from './storage';
import { reportTelemetry } from './telemetry';
import type { AvatarId, PlayerProfile } from './types';

export const STORAGE_PROFILES_KEY = 'quadratic_city_profiles_v1';
export const STORAGE_ACTIVE_PROFILE_KEY = 'quadratic_city_active_profile_v1';
export const STORAGE_SIGNED_OUT_KEY = 'quadratic_city_signed_out_v1';
export const STORAGE_LOCAL_AUTH_KEY = 'quadratic_city_local_auth_v1';
export const TEMP_RESET_PASSWORD = 'Password123';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  accentHex: string;
  surfaceHex: string;
  glyph: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'gold-crest',
    label: 'Sovereign Gold',
    accentHex: '#D1B675',
    surfaceHex: '#2B2210',
    glyph: '◆',
  },
  {
    id: 'turquoise-prism',
    label: 'Turquoise Prism',
    accentHex: '#3DC5BD',
    surfaceHex: '#0C2D2B',
    glyph: '◈',
  },
  {
    id: 'cobalt-shield',
    label: 'Cobalt Shield',
    accentHex: '#6B7CF5',
    surfaceHex: '#151D44',
    glyph: '⬡',
  },
  {
    id: 'emerald-matrix',
    label: 'Emerald Matrix',
    accentHex: '#34C759',
    surfaceHex: '#0D2F19',
    glyph: '▲',
  },
  {
    id: 'terracotta-nova',
    label: 'Terracotta Nova',
    accentHex: '#D95338',
    surfaceHex: '#38150E',
    glyph: '✦',
  },
  {
    id: 'violet-pulse',
    label: 'Violet Pulse',
    accentHex: '#A855F7',
    surfaceHex: '#27123D',
    glyph: '❖',
  },
];

const VALID_AVATAR_IDS = new Set<AvatarId>(AVATAR_OPTIONS.map((a) => a.id));

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getAvatarOption(avatarId: AvatarId | string | undefined): AvatarOption {
  const found = AVATAR_OPTIONS.find((a) => a.id === avatarId);
  return found ?? AVATAR_OPTIONS[0];
}

export function normalizeHandle(raw: string | undefined, fallbackName: string): string {
  const base = (raw && raw.trim().length > 0 ? raw : fallbackName)
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  return `@${base || 'scholar'}`;
}

export function getInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'QC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export interface CreateProfileInput {
  displayName: string;
  email?: string;
  handle?: string;
  school?: string;
  grade?: string;
  avatarId?: AvatarId;
}

function generateSecureId(prefix: string): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPlayerProfile(input: CreateProfileInput): PlayerProfile {
  const displayName = input.displayName.trim().slice(0, 28);
  const email = input.email?.trim().toLowerCase() || undefined;
  const handle = normalizeHandle(input.handle, displayName);
  const school = (input.school?.trim() || 'Sovereign Academy').slice(0, 36);
  const grade = (input.grade?.trim() || 'Grade 12 · NSC').slice(0, 24);
  const avatarId: AvatarId =
    input.avatarId && VALID_AVATAR_IDS.has(input.avatarId) ? input.avatarId : 'gold-crest';
  return {
    id: generateSecureId('player'),
    displayName,
    ...(email ? { email } : {}),
    handle,
    school,
    grade,
    avatarId,
    createdAt: new Date().toISOString(),
  };
}

function sanitizeProfile(raw: unknown): PlayerProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || r.id.trim().length === 0) return null;
  if (typeof r.displayName !== 'string' || r.displayName.trim().length < 2) return null;
  const displayName = r.displayName.trim().slice(0, 28);
  const email =
    typeof r.email === 'string' && r.email.trim().includes('@')
      ? r.email.trim().toLowerCase().slice(0, 120)
      : undefined;
  const handle = normalizeHandle(typeof r.handle === 'string' ? r.handle : undefined, displayName);
  const school =
    typeof r.school === 'string' && r.school.trim().length > 0
      ? r.school.trim().slice(0, 36)
      : 'Sovereign Academy';
  const grade =
    typeof r.grade === 'string' && r.grade.trim().length > 0
      ? r.grade.trim().slice(0, 24)
      : 'Grade 12 · NSC';
  const avatarId: AvatarId =
    typeof r.avatarId === 'string' && VALID_AVATAR_IDS.has(r.avatarId as AvatarId)
      ? (r.avatarId as AvatarId)
      : 'gold-crest';
  const createdAt =
    typeof r.createdAt === 'string' && r.createdAt.length > 0
      ? r.createdAt
      : new Date().toISOString();
  const mustChangePassword = r.mustChangePassword === true;

  return {
    id: r.id,
    displayName,
    ...(email ? { email } : {}),
    handle,
    school,
    grade,
    avatarId,
    createdAt,
    ...(mustChangePassword ? { mustChangePassword: true } : {}),
  };
}

export function readStoredProfiles(
  storage: StorageLike | null = getDefaultStorage(),
): PlayerProfile[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: PlayerProfile[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const clean = sanitizeProfile(item);
      if (clean && !seen.has(clean.id)) {
        seen.add(clean.id);
        out.push(clean);
      }
    }
    return out;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to read stored player profiles', {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

export function writeStoredProfiles(
  profiles: PlayerProfile[],
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles.slice(0, 20)));
    return true;
  } catch (err) {
    reportTelemetry('storage', 'warn', 'Failed to persist player profiles', {
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

export function readActiveProfileId(
  storage: StorageLike | null = getDefaultStorage(),
): string | null {
  if (!storage) return null;
  try {
    const id = storage.getItem(STORAGE_ACTIVE_PROFILE_KEY);
    return id && id.trim().length > 0 ? id.trim() : null;
  } catch {
    return null;
  }
}

export function writeActiveProfileId(
  profileId: string,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_ACTIVE_PROFILE_KEY, profileId);
    storage.setItem(STORAGE_SIGNED_OUT_KEY, '0');
    return true;
  } catch {
    return false;
  }
}

export function clearActiveProfileId(
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_ACTIVE_PROFILE_KEY, '');
    storage.setItem(STORAGE_SIGNED_OUT_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export function isExplicitlySignedOut(
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(STORAGE_SIGNED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function upsertPlayerProfile(
  profile: PlayerProfile,
  storage: StorageLike | null = getDefaultStorage(),
): PlayerProfile[] {
  const existing = readStoredProfiles(storage);
  const idx = existing.findIndex((p) => p.id === profile.id);
  const next =
    idx >= 0
      ? [...existing.slice(0, idx), profile, ...existing.slice(idx + 1)]
      : [profile, ...existing];
  writeStoredProfiles(next, storage);
  writeActiveProfileId(profile.id, storage);
  return next;
}

export function getActivePlayerProfile(
  storage: StorageLike | null = getDefaultStorage(),
): PlayerProfile | null {
  if (isExplicitlySignedOut(storage)) return null;
  const profiles = readStoredProfiles(storage);
  if (profiles.length === 0) return null;
  const activeId = readActiveProfileId(storage);
  if (activeId) {
    const match = profiles.find((p) => p.id === activeId);
    if (match) return match;
  }
  return profiles[0];
}

// --- Offline-safe local credential fallback (used only if backend API is unreachable) ---

interface LocalAuthRecord {
  profileId: string;
  email: string;
  passwordHash: string;
  mustChangePassword: boolean;
}

async function hashLocalPassword(email: string, password: string): Promise<string> {
  const input = `${email.trim().toLowerCase()}::cyber_exams_v2::${password}`;
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function readLocalAuthRecords(storage: StorageLike | null = getDefaultStorage()): LocalAuthRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_LOCAL_AUTH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAuthRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAuthRecords(
  records: LocalAuthRecord[],
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_LOCAL_AUTH_KEY, JSON.stringify(records.slice(0, 30)));
  } catch {
    // Ignore storage quota error
  }
}

export async function localRegisterAccount(
  input: CreateProfileInput & { email: string; password: string },
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{ ok: true; profile: PlayerProfile } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  const records = readLocalAuthRecords(storage);
  if (records.some((r) => r.email === email)) {
    return { ok: false, error: 'An account with this email address already exists. Please sign in.' };
  }
  const profile = createPlayerProfile({ ...input, email });
  const passwordHash = await hashLocalPassword(email, input.password);
  writeLocalAuthRecords(
    [{ profileId: profile.id, email, passwordHash, mustChangePassword: false }, ...records],
    storage,
  );
  upsertPlayerProfile(profile, storage);
  return { ok: true, profile };
}

export async function localLoginAccount(
  emailRaw: string,
  password: string,
  storage: StorageLike | null = getDefaultStorage(),
): Promise<
  { ok: true; profile: PlayerProfile; mustChangePassword: boolean } | { ok: false; error: string }
> {
  const email = emailRaw.trim().toLowerCase();
  const records = readLocalAuthRecords(storage);
  const rec = records.find((r) => r.email === email);
  if (!rec) {
    return { ok: false, error: 'Incorrect email address or password.' };
  }
  const candidate = await hashLocalPassword(email, password);
  if (candidate !== rec.passwordHash) {
    return { ok: false, error: 'Incorrect email address or password.' };
  }
  const profile = readStoredProfiles(storage).find((p) => p.id === rec.profileId);
  if (!profile) {
    return { ok: false, error: 'Account profile could not be found on this device.' };
  }
  const hydrated: PlayerProfile = {
    ...profile,
    email,
    ...(rec.mustChangePassword ? { mustChangePassword: true } : {}),
  };
  upsertPlayerProfile(hydrated, storage);
  return { ok: true, profile: hydrated, mustChangePassword: rec.mustChangePassword };
}

export async function localResetPassword(
  emailRaw: string,
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{ ok: true; email: string; temporaryPassword: string } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  const records = readLocalAuthRecords(storage);
  const idx = records.findIndex((r) => r.email === email);
  if (idx < 0) {
    return { ok: false, error: 'No scholar account was found with that email address.' };
  }
  const tempHash = await hashLocalPassword(email, TEMP_RESET_PASSWORD);
  const updated = [...records];
  updated[idx] = { ...updated[idx], passwordHash: tempHash, mustChangePassword: true };
  writeLocalAuthRecords(updated, storage);
  clearActiveProfileId(storage);
  return { ok: true, email, temporaryPassword: TEMP_RESET_PASSWORD };
}

export async function localChangePassword(
  emailRaw: string,
  currentPassword: string,
  newPassword: string,
  storage: StorageLike | null = getDefaultStorage(),
): Promise<{ ok: true; profile: PlayerProfile } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  if (newPassword === TEMP_RESET_PASSWORD) {
    return {
      ok: false,
      error: `Please choose a new password different from ${TEMP_RESET_PASSWORD}.`,
    };
  }
  const records = readLocalAuthRecords(storage);
  const idx = records.findIndex((r) => r.email === email);
  if (idx < 0) {
    return { ok: false, error: 'Account not found.' };
  }
  const currentHash = await hashLocalPassword(email, currentPassword);
  if (currentHash !== records[idx].passwordHash) {
    return { ok: false, error: 'Current or temporary password is incorrect.' };
  }
  const nextHash = await hashLocalPassword(email, newPassword);
  const updated = [...records];
  updated[idx] = { ...updated[idx], passwordHash: nextHash, mustChangePassword: false };
  writeLocalAuthRecords(updated, storage);

  const profile = readStoredProfiles(storage).find((p) => p.id === updated[idx].profileId);
  if (!profile) {
    return { ok: false, error: 'Account profile not found.' };
  }
  const clean: PlayerProfile = { ...profile, email, mustChangePassword: false };
  upsertPlayerProfile(clean, storage);
  return { ok: true, profile: clean };
}
