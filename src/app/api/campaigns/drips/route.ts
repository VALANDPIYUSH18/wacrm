import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { nextStepDueAt } from '@/lib/marketing/campaigns';

export async function GET() {
  try {
    const ctx = await requireRole('viewer');
    const { data: campaigns, error } = await ctx.supabase
      .from('drip_campaigns')
      .select('*')
      .eq('account_id', ctx.accountId)
      .order('created_at', { ascending: false });

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        return NextResponse.json({ campaigns: [], migrationPending: true });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const ids = (campaigns ?? []).map((c) => c.id as string);
    if (ids.length === 0) {
      return NextResponse.json({ campaigns: [] });
    }

    const [{ data: steps }, { data: enrollments }] = await Promise.all([
      ctx.supabase
        .from('drip_steps')
        .select('*')
        .in('campaign_id', ids)
        .order('step_order', { ascending: true }),
      ctx.supabase
        .from('drip_enrollments')
        .select('campaign_id, status')
        .in('campaign_id', ids)
        .eq('status', 'active'),
    ]);

    const enriched = (campaigns ?? []).map((c) => ({
      ...c,
      steps: (steps ?? []).filter((s) => s.campaign_id === c.id),
      active_enrollments: (enrollments ?? []).filter((e) => e.campaign_id === c.id)
        .length,
    }));

    return NextResponse.json({ campaigns: enriched });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));

    const name = String(body.name ?? '').trim();
    const description = body.description ? String(body.description).trim() : null;
    const stopOnReply = body.stop_on_reply !== false;
    const rawSteps = Array.isArray(body.steps) ? body.steps : [];

    if (!name || rawSteps.length === 0) {
      return NextResponse.json(
        { error: 'Campaign name and at least one step are required.' },
        { status: 400 }
      );
    }

    const { data: campaign, error: campErr } = await ctx.supabase
      .from('drip_campaigns')
      .insert({
        account_id: ctx.accountId,
        name,
        description,
        stop_on_reply: stopOnReply,
        created_by: ctx.userId,
      })
      .select()
      .single();

    if (campErr) {
      return NextResponse.json({ error: campErr.message }, { status: 500 });
    }

    const stepRows = rawSteps.map((s: { delay_hours?: number; message_text?: string }, i: number) => ({
      campaign_id: campaign.id,
      account_id: ctx.accountId,
      step_order: i + 1,
      delay_hours: Math.max(0, Number(s.delay_hours ?? 24) || 0),
      message_text: String(s.message_text ?? '').trim(),
    })).filter((s: { message_text: string }) => Boolean(s.message_text));

    if (stepRows.length > 0) {
      await ctx.supabase.from('drip_steps').insert(stepRows);
    }

    return NextResponse.json(
      { campaign: { ...campaign, steps: stepRows, active_enrollments: 0 } },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await requireRole('agent');
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '').trim();

    if (action === 'toggle') {
      const id = String(body.id ?? '').trim();
      const isActive = Boolean(body.is_active);
      const { error } = await ctx.supabase
        .from('drip_campaigns')
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('account_id', ctx.accountId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'enroll') {
      const campaignId = String(body.campaign_id ?? '').trim();
      const contactId = String(body.contact_id ?? '').trim();
      if (!campaignId || !contactId) {
        return NextResponse.json(
          { error: 'campaign_id and contact_id are required.' },
          { status: 400 }
        );
      }

      const [{ data: firstStep }, { data: conv }] = await Promise.all([
        ctx.supabase
          .from('drip_steps')
          .select('delay_hours')
          .eq('campaign_id', campaignId)
          .order('step_order', { ascending: true })
          .limit(1)
          .maybeSingle(),
        ctx.supabase
          .from('conversations')
          .select('id')
          .eq('account_id', ctx.accountId)
          .eq('contact_id', contactId)
          .order('last_message_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const { data: enrollment, error: enrErr } = await ctx.supabase
        .from('drip_enrollments')
        .insert({
          campaign_id: campaignId,
          account_id: ctx.accountId,
          contact_id: contactId,
          conversation_id: conv?.id ?? null,
          current_step: 0,
          status: 'active',
          next_run_at: nextStepDueAt(
            new Date(),
            (firstStep?.delay_hours as number | undefined) ?? 0
          ),
        })
        .select()
        .single();

      if (enrErr) return NextResponse.json({ error: enrErr.message }, { status: 500 });
      return NextResponse.json({ enrollment }, { status: 201 });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
