import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import {
  isValidPayoutMethod,
  normalizePartnerCode,
} from '@/lib/partners/commission';

function isMissingPartnerSchema(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message?.includes('partners'))
  );
}

/**
 * GET /api/partner — Load the signed-in user's partner profile, referrals, and commissions.
 */
export async function GET() {
  try {
    const { supabase, userId } = await getCurrentAccount();

    const { data: partner, error: pErr } = await supabase
      .from('partners')
      .select(
        'id, user_id, account_id, partner_code, company_name, payout_method, payout_details, commission_rate, status, created_at, updated_at'
      )
      .eq('user_id', userId)
      .maybeSingle();

    if (pErr) {
      if (isMissingPartnerSchema(pErr)) {
        return NextResponse.json({
          partner: null,
          referrals: [],
          commissions: [],
          migrationPending: true,
        });
      }
      return NextResponse.json({ error: pErr.message }, { status: 500 });
    }

    if (!partner) {
      return NextResponse.json({
        partner: null,
        referrals: [],
        commissions: [],
      });
    }

    const [{ data: referrals }, { data: commissions }] = await Promise.all([
      supabase
        .from('partner_referrals')
        .select('id, referred_account_id, partner_code, status, created_at')
        .eq('partner_id', partner.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('partner_commissions')
        .select(
          'id, account_id, plan_tier, gross_amount, commission_rate, commission_amount, currency, status, payout_reference, paid_at, created_at'
        )
        .eq('partner_id', partner.id)
        .order('created_at', { ascending: false }),
    ]);

    return NextResponse.json({
      partner,
      referrals: referrals ?? [],
      commissions: commissions ?? [],
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/partner — Enroll the signed-in user in the WACRM Partner Program.
 */
export async function POST(req: Request) {
  try {
    const { supabase, userId, accountId } = await getCurrentAccount();
    const body = (await req.json().catch(() => null)) as {
      partner_code?: string;
      company_name?: string;
      payout_method?: string;
      payout_details?: string;
    } | null;

    const code = normalizePartnerCode(body?.partner_code);
    if (!code) {
      return NextResponse.json(
        { error: 'Partner code must be at least 4 alphanumeric characters.' },
        { status: 400 }
      );
    }

    const companyName = body?.company_name?.trim() || '';
    if (!companyName) {
      return NextResponse.json(
        { error: 'Company or agency name is required.' },
        { status: 400 }
      );
    }

    const payoutMethod = body?.payout_method || 'upi';
    if (!isValidPayoutMethod(payoutMethod)) {
      return NextResponse.json({ error: 'Invalid payout method.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('partners')
      .insert({
        user_id: userId,
        account_id: accountId,
        partner_code: code,
        company_name: companyName,
        payout_method: payoutMethod,
        payout_details: body?.payout_details?.trim() || '',
        status: 'active',
      })
      .select()
      .single();

    if (error) {
      if (isMissingPartnerSchema(error)) {
        return NextResponse.json(
          { error: 'Run migration 044_partner_program.sql first.' },
          { status: 503 }
        );
      }
      if (error.code === '23505') {
        return NextResponse.json(
          { error: 'That partner code is already taken or you are already enrolled.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ partner: data }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * PATCH /api/partner — Update payout preferences for the current partner.
 */
export async function PATCH(req: Request) {
  try {
    const { supabase, userId } = await getCurrentAccount();
    const body = (await req.json().catch(() => null)) as {
      company_name?: string;
      payout_method?: string;
      payout_details?: string;
    } | null;

    const updates: Record<string, string> = {};
    if (body?.company_name?.trim()) {
      updates.company_name = body.company_name.trim();
    }
    if (body?.payout_method !== undefined) {
      if (!isValidPayoutMethod(body.payout_method)) {
        return NextResponse.json({ error: 'Invalid payout method.' }, { status: 400 });
      }
      updates.payout_method = body.payout_method;
    }
    if (body?.payout_details !== undefined) {
      updates.payout_details = body.payout_details.trim();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('partners')
      .update(updates)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ partner: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
