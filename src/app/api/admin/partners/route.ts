import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { isPlatformAdmin } from '@/lib/auth/roles';
import {
  isValidCommissionStatus,
  isValidPartnerStatus,
} from '@/lib/partners/commission';

function getAdminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

async function requirePlatformAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (!isPlatformAdmin(user.email)) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: 'Forbidden. Platform Superadmin privileges required.' },
        { status: 403 }
      ),
    };
  }
  return { user, errorResponse: null };
}

/**
 * GET /api/admin/partners — List all registered partners, referrals, and commission ledger.
 */
export async function GET() {
  try {
    const { errorResponse } = await requirePlatformAdmin();
    if (errorResponse) return errorResponse;

    const admin = getAdminClient();
    const { data: partners, error } = await admin
      .from('partners')
      .select(
        'id, user_id, account_id, partner_code, company_name, payout_method, payout_details, commission_rate, status, created_at'
      )
      .order('created_at', { ascending: false });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({
          partners: [],
          commissions: [],
          migrationPending: true,
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const [{ data: referrals }, { data: commissions }, { data: accounts }] =
      await Promise.all([
        admin.from('partner_referrals').select('id, partner_id, referred_account_id, status'),
        admin
          .from('partner_commissions')
          .select(
            'id, partner_id, account_id, plan_tier, gross_amount, commission_rate, commission_amount, currency, status, payout_reference, paid_at, created_at'
          )
          .order('created_at', { ascending: false })
          .limit(100),
        admin.from('accounts').select('id, name'),
      ]);

    const accountNameMap = new Map(
      (accounts ?? []).map((a) => [a.id as string, a.name as string])
    );

    const enrichedPartners = (partners ?? []).map((p) => {
      const pRefs = (referrals ?? []).filter((r) => r.partner_id === p.id);
      const pComms = (commissions ?? []).filter((c) => c.partner_id === p.id);
      const earnedTotal = pComms.reduce(
        (sum, c) => sum + Number(c.commission_amount || 0),
        0
      );
      const paidTotal = pComms
        .filter((c) => c.status === 'paid')
        .reduce((sum, c) => sum + Number(c.commission_amount || 0), 0);

      return {
        ...p,
        referral_count: pRefs.length,
        converted_count: pRefs.filter((r) => r.status === 'converted').length,
        earned_total: earnedTotal,
        paid_total: paidTotal,
      };
    });

    const enrichedCommissions = (commissions ?? []).map((c) => ({
      ...c,
      account_name: accountNameMap.get(c.account_id as string) || 'Workspace',
      partner_code:
        (partners ?? []).find((p) => p.id === c.partner_id)?.partner_code || '—',
    }));

    return NextResponse.json({
      partners: enrichedPartners,
      commissions: enrichedCommissions,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/partners — Update partner status/rate or mark a commission payout as paid.
 */
export async function PATCH(req: NextRequest) {
  try {
    const { errorResponse } = await requirePlatformAdmin();
    if (errorResponse) return errorResponse;

    const body = (await req.json().catch(() => null)) as {
      type?: 'partner' | 'commission';
      id?: string;
      status?: string;
      commission_rate?: number;
      payout_reference?: string;
    } | null;

    if (!body?.id || !body?.type) {
      return NextResponse.json({ error: 'type and id are required' }, { status: 400 });
    }

    const admin = getAdminClient();

    if (body.type === 'partner') {
      const updates: Record<string, unknown> = {};
      if (body.status !== undefined) {
        if (!isValidPartnerStatus(body.status)) {
          return NextResponse.json({ error: 'Invalid partner status' }, { status: 400 });
        }
        updates.status = body.status;
      }
      if (body.commission_rate !== undefined) {
        const rate = Number(body.commission_rate);
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
          return NextResponse.json(
            { error: 'commission_rate must be between 0 and 100' },
            { status: 400 }
          );
        }
        updates.commission_rate = rate;
      }
      const { data, error } = await admin
        .from('partners')
        .update(updates)
        .eq('id', body.id)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ partner: data });
    }

    if (body.type === 'commission') {
      if (!isValidCommissionStatus(body.status)) {
        return NextResponse.json({ error: 'Invalid commission status' }, { status: 400 });
      }
      const updates: Record<string, unknown> = { status: body.status };
      if (body.payout_reference !== undefined) {
        updates.payout_reference = body.payout_reference.trim() || null;
      }
      if (body.status === 'paid') {
        updates.paid_at = new Date().toISOString();
      }
      const { data, error } = await admin
        .from('partner_commissions')
        .update(updates)
        .eq('id', body.id)
        .select()
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ commission: data });
    }

    return NextResponse.json({ error: 'Unsupported update type' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
