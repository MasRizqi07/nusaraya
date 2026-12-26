import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { demoMode } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const row = getDb().prepare('SELECT 1 AS ok').get();
    if (!row || row.ok !== 1) {
      return NextResponse.json(
        { status: 'error', database: 'unreachable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(
      {
        status: 'ok',
        database: 'ok',
        demoMode,
        timestamp: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { status: 'error', database: 'error' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
