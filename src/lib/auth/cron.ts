import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

function constantTimeMatch(supplied: string, expected: string): boolean {
  const suppliedBuf = Buffer.from(supplied);
  const expectedBuf = Buffer.from(expected);
  return (
    suppliedBuf.length === expectedBuf.length &&
    timingSafeEqual(suppliedBuf, expectedBuf)
  );
}

/**
 * Verifies scheduled cron requests using constant-time comparison.
 * Accepts either:
 *   - `x-cron-secret: <AUTOMATION_CRON_SECRET>` (legacy/manual triggers)
 *   - `Authorization: Bearer <CRON_SECRET>` (Vercel Schedules / Cron Jobs)
 * Returns `null` if authorized, or a `503`/`401` NextResponse to return early.
 */
export function verifyCronRequest(request: Request): NextResponse | null {
  const automationSecret = process.env.AUTOMATION_CRON_SECRET?.trim() || '';
  const vercelSecret = process.env.CRON_SECRET?.trim() || '';

  const configured = [automationSecret, vercelSecret].filter(Boolean);
  if (configured.length === 0) {
    return NextResponse.json({ error: 'cron not configured' }, { status: 503 });
  }

  const headerSecret = request.headers.get('x-cron-secret') ?? '';
  const authHeader = request.headers.get('authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';

  const supplied = [headerSecret, bearerToken].filter(Boolean);
  for (const candidate of supplied) {
    for (const expected of configured) {
      if (constantTimeMatch(candidate, expected)) {
        return null;
      }
    }
  }

  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}
