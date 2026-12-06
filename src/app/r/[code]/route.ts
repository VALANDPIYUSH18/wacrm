import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/**
 * Public short-link redirect & click attribution route (`/r/[code]`).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const admin = getAdmin();

  const { data: link } = await admin
    .from('tracked_links')
    .select('id, account_id, target_url, clicks_count')
    .eq('short_code', code)
    .maybeSingle();

  if (!link) {
    return NextResponse.json({ error: 'Link not found' }, { status: 404 });
  }

  const url = new URL(req.url);
  const contactId = url.searchParams.get('cid') || null;
  const userAgent = req.headers.get('user-agent') || null;

  // Best-effort click recording + lead score bump
  try {
    await Promise.all([
      admin
        .from('tracked_links')
        .update({ clicks_count: (link.clicks_count ?? 0) + 1 })
        .eq('id', link.id),
      admin.from('tracked_link_clicks').insert({
        link_id: link.id,
        account_id: link.account_id,
        contact_id: contactId,
        user_agent: userAgent,
      }),
    ]);

    if (contactId) {
      const { data: contact } = await admin
        .from('contacts')
        .select('lead_score')
        .eq('id', contactId)
        .eq('account_id', link.account_id)
        .maybeSingle();
      if (contact && typeof contact.lead_score === 'number') {
        await admin
          .from('contacts')
          .update({ lead_score: contact.lead_score + 10 })
          .eq('id', contactId);
      }
    }
  } catch {
    // Never block redirect if telemetry fails
  }

  return NextResponse.redirect(link.target_url, { status: 302 });
}
