import crypto from 'node:crypto';
import type http from 'node:http';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = 'cyber_exam_arena_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const RESET_TOKEN_TTL_SECONDS = 30 * 60; // 30 minutes
export const TEMP_RESET_PASSWORD = 'Password123';

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = (await scryptAsync(password, salt, 64)) as Buffer;
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateSessionToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashSessionToken(token) };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseSessionCookie(req: http.IncomingMessage): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      const value = part.slice(idx + 1).trim();
      return value.length >= 16 && value.length <= 256 ? value : null;
    }
  }
  return null;
}

export function isSecureRequest(req: http.IncomingMessage, trustProxy = false): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (trustProxy) {
    const proto = req.headers['x-forwarded-proto'];
    if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
      return true;
    }
  }
  const socket = req.socket as { encrypted?: boolean } | undefined;
  return Boolean(socket?.encrypted);
}

export function setSessionCookie(
  res: http.ServerResponse,
  token: string,
  secure = false,
): void {
  const secureAttr = secure ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=${token}; HttpOnly; SameSite=Lax${secureAttr}; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: http.ServerResponse, secure = false): void {
  const secureAttr = secure ? '; Secure' : '';
  const cookie = `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax${secureAttr}; Path=/; Max-Age=0`;
  res.setHeader('Set-Cookie', cookie);
}
