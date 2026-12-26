import { getDb, withTransaction } from './db';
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

function digest(token: string) {
  return crypto.createHmac('sha256', sessionKey()).update(token).digest('hex');
}

export async function getSessionUserId(): Promise<number> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return demoMode ? 1 : 0;
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return 0;
  const session = getDb().prepare(
    'SELECT user_id FROM sessions WHERE token_digest = ? AND expires_at > ?'
  ).get(digest(raw), Date.now());
  const id = Number(session?.user_id);
  return Number.isSafeInteger(id) && (demoMode || id > 4) ? id : 0;
}

export async function setSessionCookie(userId: number) {
  const cookieStore = await cookies();
  const previous = cookieStore.get(SESSION_COOKIE)?.value;
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  withTransaction(db => {
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    if (previous) db.prepare('DELETE FROM sessions WHERE token_digest = ?').run(digest(previous));
    db.prepare('INSERT INTO sessions (token_digest, user_id, expires_at) VALUES (?, ?, ?)')
      .run(digest(token), userId, now + maxAge * 1000);
  });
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
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) getDb().prepare('DELETE FROM sessions WHERE token_digest = ?').run(digest(token));
  cookieStore.delete(SESSION_COOKIE);
}
