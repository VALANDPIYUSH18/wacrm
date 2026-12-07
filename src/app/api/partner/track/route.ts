import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { normalizePartnerCode } from '@/lib/partners/commission';

/**
 * POST /api/partner/track — Attribute the signed-in workspace to a partner referral code.
 * Idempotent: ignores duplicate attributions for the same workspace and blocks self-referrals.
 */
export async function POST(req: Request) {
  try {
    const { accountId, userId } = await getCurrentAccount();
    const body = (await req.json().catch(() => null)) as { code?: string } | null;
    const code = normalizePartnerCode(body?.code);

    if (!code) {
      return NextResponse.json({ attributed: false, reason: 'invalid_code' });
    }

    const admin = supabaseAdmin();

    const { data: partner, error: pErr } = await admin
      .from('partners')
      .select('id, user_id, account_id, partner_code, status')
      .eq('partner_code', code)
      .maybeSingle();

    if (pErr) {
      // Migration 044 not applied yet — fail gracefully without breaking signup/login
      return NextResponse.json({ attributed: false, reason: 'schema_unavailable' });
    }

    if (!partner || partner.status !== 'active') {
      return NextResponse.json({ attributed: false, reason: 'partner_not_active' });
    }

    if (partner.user_id === userId || partner.account_id === accountId) {
      return NextResponse.json({ attributed: false, reason: 'self_referral_blocked' });
    }

    const { error: refErr } = await admin.from('partner_referrals').upsert(
      {
        partner_id: partner.id,
        referred_account_id: accountId,
        partner_code: partner.partner_code,
        status: 'trialing',
      },
      { onConflict: 'referred_account_id', ignoreDuplicates: true }
    );

    if (refErr) {
      return NextResponse.json({ attributed: false, reason: refErr.message });
    }

    return NextResponse.json({
      attributed: true,
      partner_code: partner.partner_code,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
