-- ============================================================
-- 040_phase1_inbox_routing_csat_canned.sql
-- Phase 1 CRM Productivity & Operations:
--   1. Canned Quick Replies (/ snippets)
--   2. Auto-Routing, Business Hours & SLA Settings
--   3. Conversation SLA & CSAT tracking columns
--   4. CSAT Survey Responses
-- ============================================================

-- 1. Canned Quick Replies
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


-- 2. Routing, Business Hours, SLA & CSAT Settings (1 row per account)
CREATE TABLE IF NOT EXISTS routing_settings (
  account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  auto_assign_enabled BOOLEAN NOT NULL DEFAULT false,
  strategy TEXT NOT NULL DEFAULT 'round_robin' CHECK (strategy IN ('round_robin', 'least_busy')),
  last_assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  business_hours_enabled BOOLEAN NOT NULL DEFAULT false,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  -- Map of weekday ("mon".."sun") -> { enabled, start: "09:00", end: "18:00" }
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


-- 3. Conversation SLA & CSAT tracking columns
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS first_agent_reply_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS last_ooo_sent_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS csat_sent_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS csat_awaiting BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_conversations_sla_due
  ON conversations(account_id, sla_due_at)
  WHERE first_agent_reply_at IS NULL AND sla_due_at IS NOT NULL;


-- 4. CSAT Responses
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
