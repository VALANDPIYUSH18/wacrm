-- ============================================================
-- 041_phase2_crm_growth_commerce.sql
-- Phase 2 Full CRM Suite:
--   1. Scheduled Messages & Conversation Snooze
--   2. Contact Opt-In / Opt-Out (STOP suppression) & Lead Score
--   3. Smart Contact Segments
--   4. Drip / Sequence Campaigns & Enrollments
--   5. Link Click Tracking & A/B Broadcast fields
-- ============================================================

-- 1. Scheduled Messages & Snooze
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


-- 2. Contact Opt-Out & Lead Scoring
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opted_out BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opted_out_at TIMESTAMPTZ;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS opt_out_reason TEXT;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lead_score INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_contacts_opted_out
  ON contacts(account_id, opted_out);
CREATE INDEX IF NOT EXISTS idx_contacts_lead_score
  ON contacts(account_id, lead_score DESC);


-- 3. Smart Contact Segments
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


-- 4. Drip / Sequence Campaigns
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


-- 5. Tracked Short Links & A/B Broadcast Metadata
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
