-- ============================================================
-- 045_ai_voice_calls.sql — AI Voice Calling & Call Logs
-- ============================================================

CREATE TABLE IF NOT EXISTS voice_agent_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('bolna', 'vapi', 'retell', 'twilio')),
  api_key_encrypted TEXT NOT NULL,
  agent_or_assistant_id TEXT NOT NULL,
  caller_id_number TEXT,
  webhook_secret_encrypted TEXT,
  voice_language TEXT NOT NULL DEFAULT 'en-IN',
  system_prompt TEXT NOT NULL DEFAULT 'You are a polite sales and support assistant calling on behalf of our business. Confirm customer interest, answer common questions, and offer to send details on WhatsApp.',
  auto_call_new_leads BOOLEAN NOT NULL DEFAULT FALSE,
  auto_whatsapp_followup BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE voice_agent_configs ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_voice_agent_configs_updated_at ON voice_agent_configs;
CREATE TRIGGER set_voice_agent_configs_updated_at BEFORE UPDATE ON voice_agent_configs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS voice_agent_configs_select ON voice_agent_configs;
CREATE POLICY voice_agent_configs_select ON voice_agent_configs
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS voice_agent_configs_modify ON voice_agent_configs;
CREATE POLICY voice_agent_configs_modify ON voice_agent_configs
  FOR ALL USING (is_account_member(account_id, 'admin'));

CREATE TABLE IF NOT EXISTS voice_calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('bolna', 'vapi', 'retell', 'twilio')),
  external_call_id TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  to_number TEXT NOT NULL,
  from_number TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'ringing', 'in_progress', 'completed', 'failed', 'no_answer')),
  outcome TEXT CHECK (outcome IN ('interested', 'callback', 'not_interested', 'qualified', 'voicemail')),
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  recording_url TEXT,
  transcript TEXT,
  ai_summary TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_calls_account_created
  ON voice_calls(account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_calls_contact
  ON voice_calls(account_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_voice_calls_external
  ON voice_calls(provider, external_call_id)
  WHERE external_call_id IS NOT NULL;

ALTER TABLE voice_calls ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS set_voice_calls_updated_at ON voice_calls;
CREATE TRIGGER set_voice_calls_updated_at BEFORE UPDATE ON voice_calls
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP POLICY IF EXISTS voice_calls_select ON voice_calls;
CREATE POLICY voice_calls_select ON voice_calls
  FOR SELECT USING (is_account_member(account_id, 'viewer'));

DROP POLICY IF EXISTS voice_calls_insert ON voice_calls;
CREATE POLICY voice_calls_insert ON voice_calls
  FOR INSERT WITH CHECK (is_account_member(account_id, 'agent'));

DROP POLICY IF EXISTS voice_calls_update ON voice_calls;
CREATE POLICY voice_calls_update ON voice_calls
  FOR UPDATE USING (is_account_member(account_id, 'agent'))
  WITH CHECK (is_account_member(account_id, 'agent'));
