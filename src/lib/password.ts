import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LEN = 64;

// Precomputed valid hash shape used to normalize login timing when an email is not found.
const DUMMY_HASH =
  '00112233445566778899aabbccddeeff:' +
  '00'.repeat(KEY_LEN);

export function hashPasswordSync(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEY_LEN).toString('hex');
  return `${salt}:${derived}`;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, KEY_LEN)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash?: string | null
): Promise<boolean> {
  const effectiveHash = storedHash && storedHash.includes(':') ? storedHash : DUMMY_HASH;
  const [salt, key] = effectiveHash.split(':');
  if (!salt || !key) return false;
  const derived = (await scryptAsync(password, salt, KEY_LEN)) as Buffer;
  if (!storedHash || !storedHash.includes(':')) return false;
  try {
    const keyBuf = Buffer.from(key, 'hex');
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}
