import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { defaultRoutingSettings } from '@/lib/inbox/routing';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data, error } = await ctx.supabase
      .from('routing_settings')
      .select('*')
      .eq('account_id', ctx.accountId)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({
          settings: defaultRoutingSettings(ctx.accountId),
          migrationPending: true,
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      settings: data ?? defaultRoutingSettings(ctx.accountId),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(req: Request) {
  try {
    const ctx = await requireRole('admin');
    const body = await req.json().catch(() => ({}));
    const defaults = defaultRoutingSettings(ctx.accountId);

    const strategy = body.strategy === 'least_busy' ? 'least_busy' : 'round_robin';
    const slaMinutes = Math.max(0, Math.min(1440, Number(body.sla_first_response_minutes ?? defaults.sla_first_response_minutes) || 0));

    const payload = {
      account_id: ctx.accountId,
      auto_assign_enabled: Boolean(body.auto_assign_enabled),
      strategy,
      business_hours_enabled: Boolean(body.business_hours_enabled),
      timezone: String(body.timezone ?? defaults.timezone).trim() || defaults.timezone,
      business_hours: body.business_hours ?? defaults.business_hours,
      out_of_office_message:
        String(body.out_of_office_message ?? defaults.out_of_office_message).trim() ||
        defaults.out_of_office_message,
      sla_first_response_minutes: slaMinutes,
      csat_enabled: Boolean(body.csat_enabled),
      csat_prompt:
        String(body.csat_prompt ?? defaults.csat_prompt).trim() || defaults.csat_prompt,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await ctx.supabase
      .from('routing_settings')
      .upsert(payload, { onConflict: 'account_id' })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ settings: data });
  } catch (err) {
    return toErrorResponse(err);
  }
}
