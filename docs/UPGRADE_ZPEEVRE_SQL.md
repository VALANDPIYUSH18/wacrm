# Restore & Upgrade Previous Supabase Database (`zpeevreialerjiwnwxvv`)

Follow these 3 steps to reconnect **https://wacrm-peach-iota.vercel.app** back to your previous Supabase database (`zpeevreialerjiwnwxvv`) with all existing CRM data preserved and all Phase 1 + Phase 2 + Omnichannel (IG & Messenger) + Store & CRM features enabled:

---

## Step 1: Run Migrations `039` + `040` + `041` + `042` + `043` in `zpeevreialerjiwnwxvv`

Open your previous project's SQL Editor:
https://supabase.com/dashboard/project/zpeevreialerjiwnwxvv/sql/new

Paste and run the following SQL (all statements use `IF NOT EXISTS` / `DROP POLICY IF EXISTS` so your existing CRM data will **not** be overwritten or deleted):

```sql
-- ============================================================
-- 039: Click-to-WhatsApp Ads Attribution
-- ============================================================
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_source_id TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_source_type TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_source_url TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_headline TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_body TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_media_type TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_image_url TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_video_url TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_thumbnail_url TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_ctwa_clid TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS ad_welcome_message_text TEXT;

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_source_id TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_source_type TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_source_url TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_headline TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_body TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_media_type TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_image_url TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_video_url TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_thumbnail_url TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_ctwa_clid TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ad_welcome_message_text TEXT;

CREATE INDEX IF NOT EXISTS idx_contacts_ad_source_id ON contacts(ad_source_id);
CREATE INDEX IF NOT EXISTS idx_contacts_ad_ctwa_clid ON contacts(ad_ctwa_clid);
CREATE INDEX IF NOT EXISTS idx_conversations_ad_source_id ON conversations(ad_source_id);
CREATE INDEX IF NOT EXISTS idx_conversations_ad_ctwa_clid ON conversations(ad_ctwa_clid);

-- ============================================================
-- 040: Canned Replies, Auto-Routing, Business Hours, SLA & CSAT
-- ============================================================
CREATE TABLE IF NOT EXISTS canned_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  shortcut TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_canned_replies_account_shortcut UNIQUE (account_id, shortcut)
);

CREATE INDEX IF NOT EXISTS idx_canned_replies_account
  ON canned_replies(account_id, shortcut);

ALTER TABLE canned_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS canned_replies_select ON canned_replies;
CREATE POLICY canned_replies_select ON canned_replies
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS canned_replies_insert ON canned_replies;
CREATE POLICY canned_replies_insert ON canned_replies
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS canned_replies_update ON canned_replies;
CREATE POLICY canned_replies_update ON canned_replies
  FOR UPDATE
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS canned_replies_delete ON canned_replies;
CREATE POLICY canned_replies_delete ON canned_replies
  FOR DELETE USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS routing_settings (
  account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  auto_assign_enabled BOOLEAN NOT NULL DEFAULT false,
  strategy TEXT NOT NULL DEFAULT 'round_robin' CHECK (strategy IN ('round_robin', 'least_busy')),
  last_assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  business_hours_enabled BOOLEAN NOT NULL DEFAULT false,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  business_hours JSONB NOT NULL DEFAULT '{
    "mon": { "enabled": true, "start": "09:00", "end": "18:00" },
    "tue": { "enabled": true, "start": "09:00", "end": "18:00" },
    "wed": { "enabled": true, "start": "09:00", "end": "18:00" },
    "thu": { "enabled": true, "start": "09:00", "end": "18:00" },
    "fri": { "enabled": true, "start": "09:00", "end": "18:00" },
    "sat": { "enabled": true, "start": "10:00", "end": "14:00" },
    "sun": { "enabled": false, "start": "09:00", "end": "18:00" }
  }'::jsonb,
  out_of_office_message TEXT NOT NULL DEFAULT 'Thanks for reaching out! Our team is currently offline and will reply as soon as we are back.',
  sla_first_response_minutes INTEGER NOT NULL DEFAULT 15 CHECK (sla_first_response_minutes >= 0),
  csat_enabled BOOLEAN NOT NULL DEFAULT false,
  csat_prompt TEXT NOT NULL DEFAULT 'Thanks for chatting with us! Please rate your experience from 1 (Poor) to 5 (Excellent) by replying with a number 1-5.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE routing_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS routing_settings_select ON routing_settings;
CREATE POLICY routing_settings_select ON routing_settings
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS routing_settings_insert ON routing_settings;
CREATE POLICY routing_settings_insert ON routing_settings
  FOR INSERT WITH CHECK (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS routing_settings_update ON routing_settings;
CREATE POLICY routing_settings_update ON routing_settings
  FOR UPDATE
  USING (is_account_member(account_id, 'admin'))
  WITH CHECK (is_account_member(account_id, 'admin'));

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS first_agent_reply_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS last_ooo_sent_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS csat_sent_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS csat_awaiting BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_conversations_sla_due
  ON conversations(account_id, sla_due_at)
  WHERE first_agent_reply_at IS NULL AND sla_due_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS csat_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  agent_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_csat_responses_account_created
  ON csat_responses(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_csat_responses_agent
  ON csat_responses(account_id, agent_user_id);

ALTER TABLE csat_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS csat_responses_select ON csat_responses;
CREATE POLICY csat_responses_select ON csat_responses
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS csat_responses_insert ON csat_responses;
CREATE POLICY csat_responses_insert ON csat_responses
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

-- ============================================================
-- 041: Scheduled Messages, Snooze, Opt-Out, Segments, Drips, Links
-- ============================================================
CREATE TABLE IF NOT EXISTS scheduled_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  content_text TEXT NOT NULL,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_messages_due
  ON scheduled_messages(status, scheduled_for)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_scheduled_messages_account
  ON scheduled_messages(account_id, created_at DESC);

ALTER TABLE scheduled_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scheduled_messages_select ON scheduled_messages;
CREATE POLICY scheduled_messages_select ON scheduled_messages
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS scheduled_messages_insert ON scheduled_messages;
CREATE POLICY scheduled_messages_insert ON scheduled_messages
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS scheduled_messages_update ON scheduled_messages;
CREATE POLICY scheduled_messages_update ON scheduled_messages
  FOR UPDATE
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS snoozed_until TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_conversations_snoozed
  ON conversations(snoozed_until)
  WHERE snoozed_until IS NOT NULL;

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opted_out BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opted_out_at TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_out_reason TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lead_score INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_contacts_opted_out
  ON contacts(account_id, opted_out);
CREATE INDEX IF NOT EXISTS idx_contacts_lead_score
  ON contacts(account_id, lead_score DESC);

CREATE TABLE IF NOT EXISTS contact_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_segments_account
  ON contact_segments(account_id, created_at DESC);

ALTER TABLE contact_segments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_segments_select ON contact_segments;
CREATE POLICY contact_segments_select ON contact_segments
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS contact_segments_insert ON contact_segments;
CREATE POLICY contact_segments_insert ON contact_segments
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS contact_segments_update ON contact_segments;
CREATE POLICY contact_segments_update ON contact_segments
  FOR UPDATE
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS contact_segments_delete ON contact_segments;
CREATE POLICY contact_segments_delete ON contact_segments
  FOR DELETE USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS drip_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  stop_on_reply BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS drip_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES drip_campaigns(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  delay_hours INTEGER NOT NULL DEFAULT 24 CHECK (delay_hours >= 0),
  message_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_drip_step_order UNIQUE (campaign_id, step_order)
);

CREATE TABLE IF NOT EXISTS drip_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES drip_campaigns(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  current_step INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'stopped_reply', 'opted_out', 'cancelled')),
  next_run_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_drip_enrollments_due
  ON drip_enrollments(status, next_run_at)
  WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_drip_campaigns_account
  ON drip_campaigns(account_id, created_at DESC);

ALTER TABLE drip_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE drip_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE drip_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS drip_campaigns_select ON drip_campaigns;
CREATE POLICY drip_campaigns_select ON drip_campaigns FOR SELECT USING (is_account_member(account_id, 'viewer'));
DROP POLICY IF EXISTS drip_campaigns_write ON drip_campaigns;
CREATE POLICY drip_campaigns_write ON drip_campaigns FOR ALL
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS drip_steps_select ON drip_steps;
CREATE POLICY drip_steps_select ON drip_steps FOR SELECT USING (is_account_member(account_id, 'viewer'));
DROP POLICY IF EXISTS drip_steps_write ON drip_steps;
CREATE POLICY drip_steps_write ON drip_steps FOR ALL
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS drip_enrollments_select ON drip_enrollments;
CREATE POLICY drip_enrollments_select ON drip_enrollments FOR SELECT USING (is_account_member(account_id, 'viewer'));
DROP POLICY IF EXISTS drip_enrollments_write ON drip_enrollments;
CREATE POLICY drip_enrollments_write ON drip_enrollments FOR ALL
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

CREATE TABLE IF NOT EXISTS tracked_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  short_code TEXT NOT NULL UNIQUE,
  target_url TEXT NOT NULL,
  label TEXT,
  broadcast_id UUID REFERENCES broadcasts(id) ON DELETE SET NULL,
  clicks_count INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tracked_link_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES tracked_links(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  user_agent TEXT,
  clicked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tracked_links_account
  ON tracked_links(account_id, created_at DESC);

ALTER TABLE tracked_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracked_link_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tracked_links_select ON tracked_links;
CREATE POLICY tracked_links_select ON tracked_links FOR SELECT USING (is_account_member(account_id, 'viewer'));
DROP POLICY IF EXISTS tracked_links_write ON tracked_links;
CREATE POLICY tracked_links_write ON tracked_links FOR ALL
  USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS tracked_link_clicks_select ON tracked_link_clicks;
CREATE POLICY tracked_link_clicks_select ON tracked_link_clicks FOR SELECT USING (is_account_member(account_id, 'viewer'));

ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS ab_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS ab_variant_b_template TEXT;
ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS ab_split_percent INTEGER NOT NULL DEFAULT 50;
ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ;
ALTER TABLE broadcasts ADD COLUMN IF NOT EXISTS attributed_revenue NUMERIC(12, 2) NOT NULL DEFAULT 0;

-- ============================================================
-- 042: Omnichannel (Instagram DM & Facebook Messenger)
-- ============================================================
CREATE TABLE IF NOT EXISTS social_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('instagram', 'messenger')),
  external_account_id TEXT NOT NULL,
  page_id TEXT,
  handle_or_name TEXT,
  access_token_encrypted TEXT NOT NULL,
  webhook_subscribed BOOLEAN NOT NULL DEFAULT TRUE,
  ai_autoreply_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  capture_whatsapp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_social_channels_external
  ON social_channels(channel, external_account_id);

ALTER TABLE social_channels ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_social_channels_updated_at ON social_channels;
CREATE TRIGGER set_social_channels_updated_at BEFORE UPDATE ON social_channels
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS social_channels_select ON social_channels;
CREATE POLICY social_channels_select ON social_channels
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS social_channels_modify ON social_channels;
CREATE POLICY social_channels_modify ON social_channels
  FOR ALL USING (is_account_member(account_id, 'admin'));

ALTER TABLE contacts ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS instagram_scoped_id TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS instagram_username TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS messenger_psid TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_account_ig_sid
  ON contacts(account_id, instagram_scoped_id)
  WHERE instagram_scoped_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_account_fb_psid
  ON contacts(account_id, messenger_psid)
  WHERE messenger_psid IS NOT NULL;

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'whatsapp'
  CHECK (channel IN ('whatsapp', 'instagram', 'messenger'));
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS channel_thread_id TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS trigger_source TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS source_comment_id TEXT;

ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'whatsapp'
  CHECK (channel IN ('whatsapp', 'instagram', 'messenger'));
ALTER TABLE messages ADD COLUMN IF NOT EXISTS external_message_id TEXT;

-- ============================================================
-- 043: Store & CRM Plugins (Shopify, WooCommerce, HubSpot, Zoho)
-- ============================================================
CREATE TABLE IF NOT EXISTS workspace_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('shopify', 'woocommerce', 'hubspot', 'zoho')),
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  store_domain TEXT,
  credentials_encrypted TEXT,
  webhook_secret_encrypted TEXT,
  playbook_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  sync_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_workspace_integrations_provider_domain
  ON workspace_integrations(provider, store_domain);

ALTER TABLE workspace_integrations ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_workspace_integrations_updated_at ON workspace_integrations;
CREATE TRIGGER set_workspace_integrations_updated_at BEFORE UPDATE ON workspace_integrations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS workspace_integrations_select ON workspace_integrations;
CREATE POLICY workspace_integrations_select ON workspace_integrations
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS workspace_integrations_modify ON workspace_integrations;
CREATE POLICY workspace_integrations_modify ON workspace_integrations
  FOR ALL USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
  records_processed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integration_sync_logs_account
  ON integration_sync_logs(account_id, created_at DESC);

ALTER TABLE integration_sync_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS integration_sync_logs_select ON integration_sync_logs;
CREATE POLICY integration_sync_logs_select ON integration_sync_logs
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS integration_sync_logs_insert ON integration_sync_logs;
CREATE POLICY integration_sync_logs_insert ON integration_sync_logs
  FOR INSERT WITH CHECK (is_account_member(account_id, 'admin'));
```

---

## Step 2: Update Vercel Environment Variables for `wacrm`

1. Open your previous Supabase API settings page:
   https://supabase.com/dashboard/project/zpeevreialerjiwnwxvv/settings/api
2. Open your Vercel project Environment Variables page:
   https://vercel.com/piyushvaland0000-9783s-projects/wacrm/settings/environment-variables
3. Update these 3 **Production** variables using the values from `zpeevreialerjiwnwxvv`:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://zpeevreialerjiwnwxvv.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = *(anon/public key from `zpeevreialerjiwnwxvv`)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(service_role secret key from `zpeevreialerjiwnwxvv`)*

---

## Step 3: Redeploy `wacrm-peach-iota.vercel.app`

Once Step 1 and Step 2 are done, reply here (`"done"`) and I will run `vercel deploy --prod` to rebuild **https://wacrm-peach-iota.vercel.app** against `zpeevreialerjiwnwxvv` with all your previous CRM data and all new features live!
