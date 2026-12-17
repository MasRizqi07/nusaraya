import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const SESSION_COOKIE = 'nusaraya_session';
export const demoMode = process.env.NUSARAYA_DEMO === '1' ||
  (process.env.NODE_ENV === 'development' && process.env.NUSARAYA_DEMO !== '0');
const maxAge = 60 * 60 * 24 * 30;

declare global {
  var nusaSessionKey: Buffer | undefined;
}

function sessionKey() {
  const configured = process.env.NUSARAYA_AUTH_SECRET;
  if (configured && Buffer.byteLength(configured) >= 32) return configured;
  // Local single-process fallback. Sessions expire when the process restarts.
  return globalThis.nusaSessionKey ??= crypto.randomBytes(32);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = (storedHash || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
  } catch {
    return false;
  }
}

export function signSessionToken(userId: number): string {
  const payload = JSON.stringify({ uid: userId, iat: Date.now() });
  const b64 = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionKey()).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifySessionToken(token?: string | null): number | null {
  if (!token || token.length > 512 || token.split('.').length !== 2) return null;
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', sessionKey()).update(b64).digest('base64url');
  if (Buffer.byteLength(sig) !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf-8'));
    const age = Date.now() - parsed.iat;
    return Number.isSafeInteger(parsed.uid) && parsed.uid > 0 &&
      Number.isSafeInteger(parsed.iat) && age >= 0 && age < maxAge * 1000 &&
      (demoMode || parsed.uid > 4) ? parsed.uid : null;
  } catch {
    return null;
  }
}

export async function getSessionUserId(): Promise<number> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(raw) ?? (demoMode && !raw ? 1 : 0);
}

export async function setSessionCookie(userId: number) {
  const cookieStore = await cookies();
  const token = signSessionToken(userId);
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production' && !demoMode,
    maxAge,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
