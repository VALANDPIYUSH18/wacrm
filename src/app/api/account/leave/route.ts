import { NextResponse } from 'next/server';
import type { PostgrestError } from '@supabase/supabase-js';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';

function rpcErrorToResponse(err: PostgrestError): NextResponse {
  if (err.code === '42501') {
    return NextResponse.json({ error: err.message }, { status: 403 });
  }
  if (err.code === '22023') {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  console.error('[leave-account] unexpected RPC error:', err);
  return NextResponse.json(
    { error: 'Failed to leave workspace' },
    { status: 500 }
  );
}

/**
 * POST /api/account/leave
 * Lets any non-owner member leave the active workspace and creates a clean
 * personal workspace for them via `leave_account()` (migration 052).
 */
export async function POST() {
  try {
    const ctx = await getCurrentAccount();

    const limit = checkRateLimit(
      `account:leave:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    if (ctx.role === 'owner') {
      return NextResponse.json(
        {
          error:
            'Workspace owners cannot leave directly. Transfer ownership to another admin first.',
        },
        { status: 400 }
      );
    }

    const { data, error } = await ctx.supabase.rpc('leave_account');
    if (error) return rpcErrorToResponse(error);

    return NextResponse.json({ ok: true, newPersonalAccountId: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
