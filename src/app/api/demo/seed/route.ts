import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { INITIAL_DEMO_PRODUCTS } from '@/lib/commerce/demo-store';

const DEMO_CONTACTS = [
  {
    phone: '+919820011001',
    name: 'Aarav Mehta',
    email: 'aarav@urbanweard2c.example',
    company: 'UrbanWear D2C',
    channel: 'whatsapp' as const,
    lastMessage: 'Hi! Do you have bulk festive order pricing and COD verification?',
    replyMessage:
      'Hi Aarav! Yes — our Growth plan automates COD confirmations and cart recovery on WhatsApp. Want a payment link for a sample order?',
  },
  {
    phone: '+919820011002',
    name: 'Priya Sharma',
    email: 'priya@skylinerealty.example',
    company: 'Skyline Realty Group',
    channel: 'instagram' as const,
    lastMessage: 'Interested in 3BHK brochure & site visit slots this Saturday.',
    replyMessage:
      'Welcome Priya! Sent the SkyView Residences brochure and Saturday 11:00 AM slot options right here.',
  },
  {
    phone: '+919820011003',
    name: 'Dr. Rohan Nair',
    email: 'rohan@smilecraftdental.example',
    company: 'SmileCraft Dental Clinics',
    channel: 'whatsapp' as const,
    lastMessage: 'Need automated appointment reminders to reduce patient no-shows.',
    replyMessage:
      'Thanks Dr. Nair! Our appointment reminder flow cuts no-shows with interactive Confirm/Reschedule buttons.',
  },
];

/**
 * POST /api/demo/seed — Populate realistic sample contacts, omnichannel threads,
 * pipeline deals, and demo products into a trial workspace (idempotent).
 */
export async function POST() {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');

    // Check if demo contacts were already seeded for this workspace
    const { data: existingDemo } = await supabase
      .from('contacts')
      .select('id')
      .eq('account_id', accountId)
      .in(
        'phone',
        DEMO_CONTACTS.map((c) => c.phone)
      );

    if ((existingDemo?.length ?? 0) > 0) {
      return NextResponse.json({
        seeded: false,
        alreadySeeded: true,
        message: 'Sample demo data is already loaded in this workspace.',
      });
    }

    const now = Date.now();
    const { data: createdContacts, error: contactsErr } = await supabase
      .from('contacts')
      .insert(
        DEMO_CONTACTS.map((c) => ({
          account_id: accountId,
          user_id: userId,
          phone: c.phone,
          name: c.name,
          email: c.email,
          company: c.company,
        }))
      )
      .select('id, phone, name');

    if (contactsErr) {
      return NextResponse.json({ error: contactsErr.message }, { status: 500 });
    }

    const contactsList = createdContacts ?? [];
    let conversationsCreated = 0;
    let dealsCreated = 0;
    let productsCreated = 0;

    // Seed conversations + sample 2-way messages
    const createdConvs: Array<{ id: string; contact_id: string }> = [];
    for (let i = 0; i < contactsList.length; i++) {
      const contact = contactsList[i];
      const template = DEMO_CONTACTS[i] ?? DEMO_CONTACTS[0];
      const msgTime = new Date(now - (i + 1) * 18 * 60_000).toISOString();

      const { data: conv } = await supabase
        .from('conversations')
        .insert({
          account_id: accountId,
          user_id: userId,
          contact_id: contact.id,
          channel: template.channel,
          status: i === 0 ? 'open' : 'pending',
          last_message_text: template.replyMessage,
          last_message_at: msgTime,
          unread_count: i === 0 ? 1 : 0,
        })
        .select('id, contact_id')
        .maybeSingle();

      if (conv) {
        conversationsCreated += 1;
        createdConvs.push(conv);
        await supabase.from('messages').insert([
          {
            conversation_id: conv.id,
            sender_type: 'customer',
            content_type: 'text',
            content_text: template.lastMessage,
            channel: template.channel,
            status: 'delivered',
          },
          {
            conversation_id: conv.id,
            sender_type: 'bot',
            content_type: 'text',
            content_text: template.replyMessage,
            channel: template.channel,
            status: 'read',
          },
        ]);
      }
    }

    // Seed sample pipeline + stages + deals if no pipeline exists yet
    const { data: existingPipeline } = await supabase
      .from('pipelines')
      .select('id')
      .eq('account_id', accountId)
      .limit(1)
      .maybeSingle();

    let pipelineId = existingPipeline?.id as string | undefined;
    if (!pipelineId) {
      const { data: newPipeline } = await supabase
        .from('pipelines')
        .insert({
          account_id: accountId,
          user_id: userId,
          name: 'Sales Pipeline',
        })
        .select('id')
        .single();
      pipelineId = newPipeline?.id;
    }

    if (pipelineId && contactsList.length > 0) {
      const { data: existingStages } = await supabase
        .from('pipeline_stages')
        .select('id, position')
        .eq('pipeline_id', pipelineId)
        .order('position', { ascending: true });

      let stages = existingStages ?? [];
      if (stages.length === 0) {
        const { data: insertedStages } = await supabase
          .from('pipeline_stages')
          .insert([
            { pipeline_id: pipelineId, name: 'New Lead', position: 0, color: '#3b82f6' },
            { pipeline_id: pipelineId, name: 'Qualified', position: 1, color: '#8b5cf6' },
            { pipeline_id: pipelineId, name: 'Proposal Sent', position: 2, color: '#f59e0b' },
            { pipeline_id: pipelineId, name: 'Won', position: 3, color: '#10b981' },
          ])
          .select('id, position')
          .order('position', { ascending: true });
        stages = insertedStages ?? [];
      }

      if (stages.length > 0) {
        const { data: accRow } = await supabase
          .from('accounts')
          .select('default_currency')
          .eq('id', accountId)
          .maybeSingle();
        const currency = accRow?.default_currency === 'USD' ? 'USD' : 'INR';
        const dealValues = currency === 'USD' ? [149, 299, 499] : [12000, 28000, 45000];
        const dealRows = contactsList.map((c, idx) => ({
          account_id: accountId,
          user_id: userId,
          pipeline_id: pipelineId,
          stage_id: stages[Math.min(idx, stages.length - 1)].id,
          contact_id: c.id,
          conversation_id: createdConvs[idx]?.id ?? null,
          title: `${DEMO_CONTACTS[idx]?.company ?? c.name} — CRM Rollout`,
          value: dealValues[idx] ?? dealValues[0],
          currency,
          status: 'active',
        }));
        const { data: insertedDeals } = await supabase
          .from('deals')
          .insert(dealRows)
          .select('id');
        dealsCreated = insertedDeals?.length ?? 0;
      }
    }

    // Best-effort demo products seed if account has none yet
    try {
      const { count: prodCount } = await supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', accountId);

      if ((prodCount ?? 0) === 0) {
        const prodRows = INITIAL_DEMO_PRODUCTS.slice(0, 4).map((item) => {
          const { id: _unusedId, ...rest } = item;
          void _unusedId;
          return {
            ...rest,
            account_id: accountId,
            updated_at: new Date().toISOString(),
          };
        });
        const { data: seededProducts } = await supabase
          .from('products')
          .upsert(prodRows, { onConflict: 'account_id,sku' })
          .select('id');
        productsCreated = seededProducts?.length ?? 0;
      }
    } catch {
      // Non-fatal if products migration wasn't applied
    }

    return NextResponse.json({
      seeded: true,
      alreadySeeded: false,
      counts: {
        contacts: contactsList.length,
        conversations: conversationsCreated,
        deals: dealsCreated,
        products: productsCreated,
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
