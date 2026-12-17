import { NextResponse } from 'next/server';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';
import { lookupGstin } from '@/lib/gst/lookup';

export const maxDuration = 20;

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`gst:lookup:${ip}`, RATE_LIMITS.gstLookup);
  if (!limit.success) return rateLimitResponse(limit);

  const { searchParams } = new URL(request.url);
  const rawGstin = searchParams.get('gstin') ?? '';

  if (!rawGstin.trim()) {
    return NextResponse.json(
      { error: 'gstin query parameter is required' },
      { status: 400 }
    );
  }

  const outcome = await lookupGstin(rawGstin);
  if (!outcome.ok || !outcome.profile) {
    return NextResponse.json(
      { error: outcome.error || 'Invalid GSTIN' },
      { status: 400 }
    );
  }

  return NextResponse.json({ profile: outcome.profile });
}
