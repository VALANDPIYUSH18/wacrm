import { NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/auth/cron';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { deliverBroadcastBatch } from '@/lib/whatsapp/broadcast-core';

export const maxDuration = 60;

/**
 * Background broadcast batch worker (`POST /api/queues/broadcasts`).
 * Processes up to `batchSize` recipients per serverless execution and chains
 * remaining recipients so 10,000–50,000+ broadcasts complete without timeouts.
 */
export async function POST(request: Request) {
  const authError = verifyCronRequest(request);
  if (authError) return authError;

  const body = (await request.json().catch(() => null)) as {
    broadcastId?: string;
    recipients?: {
      recipientRowId: string;
      phone: string;
      params: string[];
    }[];
    batchSize?: number;
  } | null;

  if (!body?.broadcastId) {
    return NextResponse.json({ error: 'broadcastId is required' }, { status: 400 });
  }

  const baseUrl = new URL(request.url).origin;
  const admin = supabaseAdmin();
  const result = await deliverBroadcastBatch(admin, {
    broadcastId: body.broadcastId,
    recipients: body.recipients,
    batchSize: body.batchSize,
    baseUrl,
  });

  return NextResponse.json(result);
}
