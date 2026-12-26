import { NextResponse } from 'next/server';

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function privateJson(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set('Cache-Control', 'private, no-store');
  return NextResponse.json(data, { ...init, headers });
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function asRequiredString(
  value: unknown,
  fieldLabel: string,
  opts: { min?: number; max?: number } = {}
): string {
  if (typeof value !== 'string') {
    throw new AppError(`${fieldLabel} harus berupa teks.`, 400);
  }
  const trimmed = value.trim();
  const min = opts.min ?? 1;
  const max = opts.max ?? 5000;
  if (trimmed.length < min || trimmed.length > max) {
    throw new AppError(`${fieldLabel} harus ${min} sampai ${max} karakter.`, 400);
  }
  return trimmed;
}

export function asOptionalString(
  value: unknown,
  fieldLabel: string,
  opts: { max?: number; fallback?: string } = {}
): string {
  if (value === undefined || value === null) return opts.fallback ?? '';
  if (typeof value !== 'string') {
    throw new AppError(`${fieldLabel} harus berupa teks.`, 400);
  }
  const trimmed = value.trim();
  const max = opts.max ?? 5000;
  if (trimmed.length > max) {
    throw new AppError(`${fieldLabel} maksimal ${max} karakter.`, 400);
  }
  return trimmed || (opts.fallback ?? '');
}

export function asInt(
  value: unknown,
  fieldLabel: string,
  opts: { min?: number; max?: number } = {}
): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new AppError(`${fieldLabel} harus berupa bilangan bulat.`, 400);
  }
  if (opts.min !== undefined && value < opts.min) {
    throw new AppError(`${fieldLabel} minimal ${opts.min.toLocaleString('id-ID')}.`, 400);
  }
  if (opts.max !== undefined && value > opts.max) {
    throw new AppError(`${fieldLabel} maksimal ${opts.max.toLocaleString('id-ID')}.`, 400);
  }
  return value;
}

export function asOptionalInt(
  value: unknown,
  fieldLabel: string,
  fallback: number,
  opts: { min?: number; max?: number } = {}
): number {
  if (value === undefined || value === null) return fallback;
  return asInt(value, fieldLabel, opts);
}

export function asOptionalBool(
  value: unknown,
  fieldLabel: string,
  fallback: boolean
): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'boolean') {
    throw new AppError(`${fieldLabel} harus bernilai benar atau salah.`, 400);
  }
  return value;
}

export function asEnum<const T extends readonly string[]>(
  value: unknown,
  allowed: T,
  fieldLabel: string,
  fallback?: T[number]
): T[number] {
  if ((value === undefined || value === null) && fallback !== undefined) {
    return fallback;
  }
  if (typeof value !== 'string' || !allowed.includes(value as T[number])) {
    throw new AppError(`${fieldLabel} tidak valid.`, 400);
  }
  return value as T[number];
}

const SAFE_LOCAL_IMAGE = /^\/catalog\/[A-Za-z0-9._-]+\.(webp|png|jpe?g)$/i;
const SAFE_DATA_IMAGE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/i;
const MAX_IMAGE_DATA_LENGTH = 512_000;

export function asSafeImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError('URL gambar harus berupa teks.', 400);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (SAFE_LOCAL_IMAGE.test(trimmed)) return trimmed;
  if (trimmed.length <= MAX_IMAGE_DATA_LENGTH && SAFE_DATA_IMAGE.test(trimmed)) {
    return trimmed;
  }
  throw new AppError(
    'Format gambar tidak didukung. Gunakan foto WebP, PNG, atau JPEG maksimal 380 KB.',
    400
  );
}

export function safeParseVariants(raw: unknown): string[] {
  if (typeof raw !== 'string') return ['Standar'];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim());
      if (cleaned.length > 0) return cleaned;
    }
  } catch {
    // Fallback to default variant when legacy JSON is malformed.
  }
  return ['Standar'];
}

declare global {
  var __nusarayaRateBuckets: Map<string, number[]> | undefined;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const buckets = (globalThis.__nusarayaRateBuckets ??= new Map());
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (buckets.get(key) ?? []).filter((ts: number) => ts > cutoff);
  if (recent.length >= maxRequests) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 5000) {
    for (const [bucketKey, timestamps] of buckets.entries()) {
      if (!timestamps.some((ts: number) => ts > cutoff)) buckets.delete(bucketKey);
    }
  }
  return true;
}

export function handleRouteError(
  error: unknown,
  fallbackMessage: string,
  logTag: string
) {
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(logTag, error instanceof Error ? error.name : 'unknown_error');
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
