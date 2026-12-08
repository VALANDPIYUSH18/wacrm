-- ============================================================
-- 042_omnichannel_ig_messenger.sql — Omnichannel (Instagram & Messenger)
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

-- Contacts can now originate on Instagram or Messenger before a phone is shared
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

-- Multi-channel threads & messages
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'whatsapp'
  CHECK (channel IN ('whatsapp', 'instagram', 'messenger'));
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS channel_thread_id TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS trigger_source TEXT;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS source_comment_id TEXT;

-- Allow one conversation per (account, contact, channel) instead of one total
ALTER TABLE conversations DROP CONSTRAINT IF EXISTS uq_conversations_account_contact;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_conversations_account_contact_channel'
      AND conrelid = 'conversations'::regclass
  ) THEN
    ALTER TABLE conversations
      ADD CONSTRAINT uq_conversations_account_contact_channel
      UNIQUE (account_id, contact_id, channel);
  END IF;
END $$;

ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel TEXT NOT NULL DEFAULT 'whatsapp'
  CHECK (channel IN ('whatsapp', 'instagram', 'messenger'));
ALTER TABLE messages ADD COLUMN IF NOT EXISTS external_message_id TEXT;
