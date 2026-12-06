-- ============================================================
-- Migration 039: Click-to-WhatsApp Ads Attribution on Contacts and Conversations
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
